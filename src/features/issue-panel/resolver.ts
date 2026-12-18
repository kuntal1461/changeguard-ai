/**
 * Backend for the issue panel. Runs as the viewing user (asUser). On open it records issues
 * seen for the first time and catches up missed edits (T-0207), hides linked issues the user
 * cannot see, and returns what the panel shows (T-0801). Actions: sign off / re-approve
 * (T-0503), save the reason for a change and notify approvers after confirming (T-0805), request
 * re-approval (T-1002), create retest tasks (T-1001), mark as not material and undo (T-1003),
 * "Not relevant here" on a rule and undo (T-0603), save a ready-made filter (T-0904), pick the
 * view the panel opens in (T-0806) and finish the first-run tour (T-0807); the last two only
 * write the user's own preferences to app storage.
 * Every action that writes to Jira is called only after the user confirmed in the panel.
 * The acting user always comes from the resolver context, never from the payload.
 */
import Resolver from '@forge/resolver';
import type { RuleFeedback } from '../../adapters/storage/rule-feedback';
import { createRemediationTasks } from '../../operations/create-remediation-tasks';
import { getChangeImpact } from '../../operations/get-change-impact';
import { notifyApprovers } from '../../operations/notify-approvers';
import {
  getDesignDocs,
  linkDesignDoc,
  suggestDesignDocs,
} from '../../operations/suggest-design-docs';
import {
  designLinkDeps,
  filterDeps,
  notifyDeps,
  panelDeps,
  prefsDeps,
  remediationDeps,
  ruleFeedbackDeps,
  ruleFeedbackLog,
} from '../../operations/production-deps';
import {
  markNotMaterial,
  undoNotMaterial,
  undoReapproval,
} from '../../operations/review-decisions';
import { markRuleNotRelevant, undoRuleFeedback } from '../../operations/rule-feedback';
import {
  chooseViewerRole,
  getViewerPrefs,
  isViewerRole,
  setTourDone,
  type ViewerPrefs,
} from '../../operations/panel-preferences';
import { createSavedFilter, isFilterId } from '../../operations/saved-filters';
import { saveChangeReason } from '../../operations/save-change-reason';
import { isSignOffRole, signOffVersion } from '../../operations/sign-off-version';
import { roleLabel } from '../../core/summary/property-summary';
import { copy } from '../../shared/copy';
import { panelView, type PanelView } from './view-model';
import {
  designCardView,
  suggestionRows,
  type DesignCardView,
  type SuggestionRow,
} from './design-model';

export type PanelResponse = { ok: true; view: PanelView } | { ok: false };

/** Result of a panel action: the refreshed panel plus a short message. */
export type ActionResponse =
  | { ok: true; view: PanelView; message: string; tone: 'success' | 'information' }
  | { ok: false; message: string };

/** The issue id Jira passes to an issue panel. */
export function issueIdFrom(context: unknown): string | undefined {
  const id = (context as { extension?: { issue?: { id?: string | number } } } | undefined)
    ?.extension?.issue?.id;
  return id === undefined ? undefined : String(id);
}

/** The signed-in user. */
export function accountIdFrom(context: unknown): string | undefined {
  const id = (context as { accountId?: unknown } | undefined)?.accountId;
  return typeof id === 'string' && id ? id : undefined;
}

/** The site's cloud id, for Teamwork Graph (T-0408); missing = graph features hidden. */
export function cloudIdFrom(context: unknown): string | undefined {
  const id = (context as { cloudId?: unknown } | undefined)?.cloudId;
  return typeof id === 'string' && /^[\w-]{1,64}$/.test(id) ? id : undefined;
}

/** getPanelState for the issue in the panel's context. */
export async function getPanelState(
  issueId: string,
  viewer?: string,
  cloudId?: string,
): Promise<PanelResponse> {
  try {
    const { record, hidden, teams } = await getChangeImpact(panelDeps(cloudId), issueId);
    let feedback: RuleFeedback[] = [];
    // Without stored preferences the panel still works: automatic view, tour hidden.
    let prefs: ViewerPrefs = { tourDone: true };
    if (viewer) {
      try {
        feedback = await ruleFeedbackLog().list(record.projectKey);
      } catch (err) {
        console.error(`ChangeGuard panel: rule feedback not loaded for ${issueId}`, err);
      }
      try {
        prefs = await getViewerPrefs(prefsDeps(), viewer);
      } catch (err) {
        console.error(`ChangeGuard panel: preferences not loaded for ${issueId}`, err);
      }
    }
    return { ok: true, view: panelView(record, hidden, viewer, feedback, prefs, teams) };
  } catch (err) {
    console.error(`ChangeGuard panel: could not load issue ${issueId}`, err);
    return { ok: false };
  }
}

/** Run an action, then return the refreshed panel with its message. */
async function act(
  issueId: string,
  viewer: string,
  failed: string,
  run: () => Promise<{ message: string; tone: 'success' | 'information' }>,
): Promise<ActionResponse> {
  try {
    const { message, tone } = await run();
    const state = await getPanelState(issueId, viewer);
    return state.ok ? { ok: true, view: state.view, message, tone } : { ok: false, message };
  } catch (err) {
    console.error(`ChangeGuard panel: action failed on issue ${issueId}`, err);
    return { ok: false, message: failed };
  }
}

const resolver = new Resolver();

resolver.define('getPanelState', async ({ context }): Promise<PanelResponse> => {
  const issueId = issueIdFrom(context);
  return issueId
    ? getPanelState(issueId, accountIdFrom(context), cloudIdFrom(context))
    : { ok: false };
});

resolver.define('signOffVersion', async ({ context, payload }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  const role = (payload as { role?: unknown } | undefined)?.role;
  if (!issueId || !accountId || !isSignOffRole(role))
    return { ok: false, message: copy.signOff.failed };
  return act(issueId, accountId, copy.signOff.failed, async () => {
    const { record, outcome } = await signOffVersion(panelDeps(), { issueId, accountId, role });
    const v = record.versions[record.versions.length - 1]?.v ?? 0;
    return outcome === 'recorded'
      ? { message: copy.signOff.recorded(roleLabel(role), v), tone: 'success' }
      : { message: copy.signOff.already, tone: 'information' };
  });
});

resolver.define('saveChangeReason', async ({ context, payload }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  const { version, reason } = (payload ?? {}) as { version?: unknown; reason?: unknown };
  if (!issueId || !accountId || typeof version !== 'number' || typeof reason !== 'string')
    return { ok: false, message: copy.nudge.reasonFailed };
  return act(issueId, accountId, copy.nudge.reasonFailed, async () => {
    await saveChangeReason(panelDeps(), { issueId, accountId, version, reason });
    return { message: copy.nudge.reasonSaved, tone: 'success' };
  });
});

/** Called only after the user confirmed in the panel: it writes a Jira comment. */
resolver.define('notifyApprovers', async ({ context }): Promise<ActionResponse> => {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  if (!issueId || !accountId) return { ok: false, message: copy.nudge.notifyFailed };
  return act(issueId, accountId, copy.nudge.notifyFailed, async () => {
    const { outcome } = await notifyApprovers(notifyDeps(), { issueId, accountId });
    if (outcome === 'notified') return { message: copy.nudge.notified, tone: 'success' };
    return {
      message:
        outcome === 'already-notified' ? copy.nudge.alreadyNotified : copy.nudge.nothingToNotify,
      tone: 'information',
    };
  });
});

/** Context user and issue, or undefined. */
function who(context: unknown): { issueId: string; accountId: string } | undefined {
  const issueId = issueIdFrom(context);
  const accountId = accountIdFrom(context);
  return issueId && accountId ? { issueId, accountId } : undefined;
}

/** Called only after the user confirmed: creates Jira Tasks as the user. */
resolver.define('createRetestTasks', async ({ context }): Promise<ActionResponse> => {
  const w = who(context);
  if (!w) return { ok: false, message: copy.remediation.failed };
  return act(w.issueId, w.accountId, copy.remediation.failed, async () => {
    const r = await createRemediationTasks(remediationDeps(), { ...w, confirm: true });
    if (r.outcome === 'nothing-to-retest')
      return { message: copy.remediation.none, tone: 'information' };
    if (r.unlinked.length || r.failed.length)
      return {
        message: copy.remediation.partly(
          [...r.created, ...r.existing].map((t) => t.task),
          r.failed,
          r.unlinked.map((t) => t.task),
        ),
        tone: 'information',
      };
    if (r.outcome === 'already-created')
      return {
        message: copy.remediation.already(r.existing.map((t) => t.task)),
        tone: 'information',
      };
    const tasks = r.created.map((t) => t.task);
    return { message: copy.remediation.created(tasks), tone: 'success' };
  });
});

resolver.define('markNotMaterial', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const reason = (payload as { reason?: unknown } | undefined)?.reason;
  if (!w || typeof reason !== 'string' || !reason.trim())
    return { ok: false, message: copy.decisions.dismissFailed };
  return act(w.issueId, w.accountId, copy.decisions.dismissFailed, async () => {
    const { outcome, roles } = await markNotMaterial(panelDeps(), { ...w, reason });
    return outcome === 'done'
      ? { message: copy.decisions.dismissed(roles), tone: 'success' }
      : { message: copy.decisions.nothingToDismiss, tone: 'information' };
  });
});

resolver.define('undoNotMaterial', async ({ context }): Promise<ActionResponse> => {
  const w = who(context);
  if (!w) return { ok: false, message: copy.decisions.undoFailed };
  return act(w.issueId, w.accountId, copy.decisions.undoFailed, async () => {
    const { outcome } = await undoNotMaterial(panelDeps(), w);
    return outcome === 'done'
      ? { message: copy.decisions.undoDismissDone, tone: 'success' }
      : { message: copy.decisions.nothingToUndo, tone: 'information' };
  });
});

resolver.define('undoReapproval', async ({ context }): Promise<ActionResponse> => {
  const w = who(context);
  if (!w) return { ok: false, message: copy.decisions.undoFailed };
  return act(w.issueId, w.accountId, copy.decisions.undoFailed, async () => {
    const { outcome } = await undoReapproval(panelDeps(), w);
    return outcome === 'done'
      ? { message: copy.decisions.undoReapproveDone, tone: 'success' }
      : { message: copy.decisions.nothingToUndo, tone: 'information' };
  });
});

resolver.define('markRuleNotRelevant', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const rule = (payload as { rule?: unknown } | undefined)?.rule;
  if (!w || typeof rule !== 'string' || !/^R\d{1,2}$/.test(rule))
    return { ok: false, message: copy.ruleFeedback.failed };
  return act(w.issueId, w.accountId, copy.ruleFeedback.failed, async () => {
    const r = await markRuleNotRelevant(ruleFeedbackDeps(), { ...w, rule });
    if (r.outcome === 'lowered')
      return { message: copy.ruleFeedback.lowered(rule, r.to ?? 0), tone: 'success' };
    const message =
      r.outcome === 'forbidden'
        ? copy.ruleFeedback.forbidden
        : r.outcome === 'not-fired'
          ? copy.ruleFeedback.notFired
          : copy.ruleFeedback.nothing;
    return { message, tone: 'information' };
  });
});

resolver.define('undoRuleFeedback', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const feedbackId = (payload as { feedbackId?: unknown } | undefined)?.feedbackId;
  if (!w || typeof feedbackId !== 'string') return { ok: false, message: copy.ruleFeedback.failed };
  return act(w.issueId, w.accountId, copy.ruleFeedback.failed, async () => {
    const r = await undoRuleFeedback(ruleFeedbackDeps(), { ...w, feedbackId });
    if (r.outcome === 'undone')
      return { message: copy.ruleFeedback.undone(r.rule ?? '', r.to ?? 0), tone: 'success' };
    return {
      message:
        r.outcome === 'forbidden' ? copy.ruleFeedback.forbidden : copy.decisions.nothingToUndo,
      tone: 'information',
    };
  });
});

/** Called only after the user confirmed: saves a Jira filter owned by the user. */
resolver.define('saveFilter', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const filter = (payload as { filter?: unknown } | undefined)?.filter;
  if (!w || !isFilterId(filter)) return { ok: false, message: copy.filters.failed };
  return act(w.issueId, w.accountId, copy.filters.failed, async () => {
    const r = await createSavedFilter(filterDeps(), { issueId: w.issueId, filter, confirm: true });
    if (r.outcome === 'updated')
      return { message: copy.filters.updated(r.filter.name), tone: 'success' };
    return r.outcome === 'created'
      ? { message: copy.filters.created(r.filter.name), tone: 'success' }
      : { message: copy.filters.exists(r.filter.name), tone: 'information' };
  });
});

/** Pick the view the panel opens in for this user (T-0806); "auto" goes back to automatic. */
resolver.define('chooseViewerRole', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const role = (payload as { role?: unknown } | undefined)?.role;
  if (!w || (role !== 'auto' && !isViewerRole(role)))
    return { ok: false, message: copy.role.failed };
  return act(w.issueId, w.accountId, copy.role.failed, async () => {
    await chooseViewerRole(prefsDeps(), w.accountId, role === 'auto' ? null : role);
    return {
      message: role === 'auto' ? copy.role.savedAuto : copy.role.saved(copy.role.name[role]),
      tone: 'success',
    };
  });
});

/** Finish or skip the first-run tour (`done: true`), or show it again (`done: false`) (T-0807). */
resolver.define('setTourDone', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const done = (payload as { done?: unknown } | undefined)?.done;
  if (!w || typeof done !== 'boolean') return { ok: false, message: copy.tour.failed };
  return act(w.issueId, w.accountId, copy.tour.failed, async () => {
    await setTourDone(prefsDeps(), w.accountId, done);
    return { message: '', tone: 'information' };
  });
});

export type DesignCardResponse = { ok: true; card: DesignCardView } | { ok: false };
export type SuggestionsResponse =
  { ok: true; rows: SuggestionRow[]; message?: string } | { ok: false; message: string };

/** Design docs card: the tracked docs as stored by the panel's sync, read as the user. */
resolver.define('getDesignDocs', async ({ context }): Promise<DesignCardResponse> => {
  const issueId = issueIdFrom(context);
  if (!issueId) return { ok: false };
  try {
    const state = await getDesignDocs(designLinkDeps(), issueId);
    return { ok: true, card: designCardView(state.docs, state.evidence) };
  } catch (err) {
    console.error(`ChangeGuard panel: design docs not loaded for ${issueId}`, err);
    return { ok: false };
  }
});

/** CQL suggestions (reads only, as the user). */
resolver.define('suggestDesignDocs', async ({ context }): Promise<SuggestionsResponse> => {
  const issueId = issueIdFrom(context);
  if (!issueId) return { ok: false, message: copy.design.suggestionsFailed };
  try {
    const r = await suggestDesignDocs(designLinkDeps(), issueId);
    if (r.outcome === 'nothing-to-search')
      return { ok: true, rows: [], message: copy.design.nothingToSearch };
    return r.suggestions.length
      ? { ok: true, rows: suggestionRows(r.suggestions) }
      : { ok: true, rows: [], message: copy.design.noSuggestions };
  } catch (err) {
    console.error(`ChangeGuard panel: design suggestions failed for ${issueId}`, err);
    return { ok: false, message: copy.design.suggestionsFailed };
  }
});

/** Called only after the user confirmed: adds a remote link to the page as the user. */
resolver.define('linkDesignDoc', async ({ context, payload }): Promise<ActionResponse> => {
  const w = who(context);
  const pageId = (payload as { pageId?: unknown } | undefined)?.pageId;
  if (!w || typeof pageId !== 'string' || !/^\d{1,20}$/.test(pageId))
    return { ok: false, message: copy.design.linkFailed };
  return act(w.issueId, w.accountId, copy.design.linkFailed, async () => {
    const r = await linkDesignDoc(designLinkDeps(), { ...w, pageId, confirm: true });
    return r.outcome === 'linked'
      ? { message: copy.design.linked(r.title), tone: 'success' }
      : { message: copy.design.alreadyLinked(r.title), tone: 'information' };
  });
});

export const panelResolver = resolver.getDefinitions();
