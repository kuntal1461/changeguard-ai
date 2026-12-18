/**
 * Project settings (T-1103, FR-28): read and save `config:{projectKey}` for project admins only.
 * The admin check runs here, on the server, as the viewing user, so hiding the page is never the
 * only guard. Input comes from the browser, so every field is checked before anything is stored.
 */
import type { FieldInfo, JiraIssuesPort } from '../adapters/jira/issues';
import type { ProjectPermissionsPort } from '../adapters/jira/permissions';
import type { ProjectStatusesPort } from '../adapters/jira/statuses';
import type { ConfigStore, StoredProjectConfig } from '../adapters/storage/config';
import { sameStatus } from '../core/evidence/status-map';
import type { EvidenceKind, ProjectConfig } from '../core/types';
import { RULES } from '../shared/config/defaults';
import type { ProjectConfigWithPolicy } from './severity-policy';

export interface SettingsDeps {
  config: ConfigStore;
  /** Must act as the viewing user (asUser). */
  permissions: Pick<ProjectPermissionsPort, 'canAdministerProject'>;
  /** Must act as the viewing user (asUser); used to list fields for the AC field choice. */
  jira: Pick<JiraIssuesPort, 'getFields'>;
  /** Resolve the target before saving, so new gates validate using stored data alone. */
  statuses: ProjectStatusesPort;
  log?(message: string): void;
}

/** What the settings form may send. Every part is optional; missing parts keep their value. */
export interface ProjectSettingsInput {
  /** Status name → sign-off role. Replaces the whole mapping. */
  statusMap?: Record<string, EvidenceKind>;
  /** Custom field id, or null / "" for automatic (the field found by name). */
  acFieldId?: string | null;
  /** Rule id → weight; merged over the current weights. */
  ruleWeights?: Record<string, number>;
  minorPaths?: string[];
  highRiskPaths?: string[];
  releaseGate?: { enabled?: boolean; targetStatus?: string; allowOverride?: boolean };
  /** Severity policy (T-0903): comment automatically on High/Critical. Default off. */
  autoCommentHighRisk?: boolean;
}

/** Field codes; the UI maps each to a sentence in copy.settings.errors. */
export type SettingsField =
  | 'status-map'
  | 'ac-field'
  | 'rule-weight'
  | 'minor-paths'
  | 'high-risk-paths'
  | 'target-status'
  | 'auto-comment';

export const SETTINGS_LIMITS = {
  statuses: 50,
  nameLength: 100,
  patterns: 50,
  patternLength: 200,
  minWeight: 0,
  maxWeight: 2,
} as const;

export const SIGN_OFF_KINDS: readonly EvidenceKind[] = [
  'dev-start',
  'pr',
  'qa',
  'product',
  'uat',
  'design-review',
];

const RULE_IDS = new Set(RULES.map((r) => r.id));
const AC_FIELD_ID = /^customfield_\d{1,10}$/;

export type Validated =
  | { ok: true; config: ProjectConfigWithPolicy & StoredProjectConfig }
  | { ok: false; errors: SettingsField[] };

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

function cleanStatusMap(raw: unknown): Record<string, EvidenceKind> | null {
  if (!isRecord(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length > SETTINGS_LIMITS.statuses) return null;
  const out = new Map<string, EvidenceKind>();
  for (const [name, kind] of entries) {
    const key = name.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!key || key.length > SETTINGS_LIMITS.nameLength) return null;
    if (!SIGN_OFF_KINDS.includes(kind as EvidenceKind)) return null;
    const before = out.get(key);
    if (before !== undefined && before !== kind) return null; // one role per status
    out.set(key, kind as EvidenceKind);
  }
  return Object.fromEntries(out);
}

/** Trimmed, de-duplicated patterns; null when the list breaks a limit. */
export function cleanPatterns(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  if (!raw.every((p) => typeof p === 'string')) return null;
  const list = [...new Set((raw as string[]).map((p) => p.trim()).filter(Boolean))];
  if (list.length > SETTINGS_LIMITS.patterns) return null;
  if (list.some((p) => p.length > SETTINGS_LIMITS.patternLength || /\s/.test(p))) return null;
  return list;
}

function cleanWeights(
  raw: unknown,
  current: Record<string, number>,
): Record<string, number> | null {
  if (!isRecord(raw)) return null;
  const out = { ...current };
  for (const [id, w] of Object.entries(raw)) {
    if (!RULE_IDS.has(id)) return null;
    if (typeof w !== 'number' || !Number.isFinite(w)) return null;
    if (w < SETTINGS_LIMITS.minWeight || w > SETTINGS_LIMITS.maxWeight) return null;
    out[id] = w;
  }
  return out;
}

/** Check the form against the current settings and return the settings to store. Pure. */
export function validateProjectSettings(input: unknown, current: StoredProjectConfig): Validated {
  const errors: SettingsField[] = [];
  const next: ProjectConfigWithPolicy & StoredProjectConfig = {
    ...current,
    releaseGate: { ...current.releaseGate },
  };
  const form = isRecord(input) ? input : {};

  if (form.statusMap !== undefined) {
    const map = cleanStatusMap(form.statusMap);
    if (map) next.statusMap = map;
    else errors.push('status-map');
  }

  if (form.acFieldId !== undefined) {
    const id = form.acFieldId;
    if (id === null || id === '') delete next.acFieldId;
    else if (typeof id === 'string' && AC_FIELD_ID.test(id.trim())) next.acFieldId = id.trim();
    else errors.push('ac-field');
  }

  if (form.ruleWeights !== undefined) {
    const weights = cleanWeights(form.ruleWeights, current.ruleWeights);
    if (weights) next.ruleWeights = weights;
    else errors.push('rule-weight');
  }

  for (const [key, field] of [
    ['minorPaths', 'minor-paths'],
    ['highRiskPaths', 'high-risk-paths'],
  ] as const) {
    if (form[key] === undefined) continue;
    const list = cleanPatterns(form[key]);
    if (list) next[key] = list;
    else errors.push(field);
  }

  if (form.releaseGate !== undefined) {
    const gate = isRecord(form.releaseGate) ? form.releaseGate : null;
    if (!gate) errors.push('target-status');
    else {
      if (typeof gate.enabled === 'boolean') next.releaseGate.enabled = gate.enabled;
      if (typeof gate.allowOverride === 'boolean')
        next.releaseGate.allowOverride = gate.allowOverride;
      if (gate.targetStatus !== undefined) {
        const status = typeof gate.targetStatus === 'string' ? gate.targetStatus.trim() : '';
        if (status && status.length <= SETTINGS_LIMITS.nameLength) {
          if (!sameStatus(status, current.releaseGate.targetStatus))
            delete next.releaseGate.targetStatusIds;
          next.releaseGate.targetStatus = status;
        } else errors.push('target-status');
      }
    }
  }

  if (form.autoCommentHighRisk !== undefined) {
    if (typeof form.autoCommentHighRisk === 'boolean')
      next.autoCommentHighRisk = form.autoCommentHighRisk;
    else errors.push('auto-comment');
  }

  return errors.length ? { ok: false, errors } : { ok: true, config: next };
}

export interface SettingsView {
  config: ProjectConfigWithPolicy;
  /** Custom fields the AC field may be set to. */
  fields: FieldInfo[];
  /** The AC field found by name on first run, if any (what "automatic" means). */
  detectedAcFieldId: string | null;
}

export type SettingsResult =
  | { ok: true; settings: SettingsView }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'invalid'; errors: SettingsField[] };

async function isAdmin(deps: SettingsDeps, projectKey: string): Promise<boolean> {
  try {
    return await deps.permissions.canAdministerProject(projectKey);
  } catch (err) {
    // Fail closed: when Jira cannot say, the caller is not an admin.
    deps.log?.(
      `ChangeGuard settings ${projectKey}: permission check failed (${err instanceof Error ? err.message : String(err)})`,
    );
    return false;
  }
}

async function view(
  deps: SettingsDeps,
  projectKey: string,
  config?: ProjectConfig,
): Promise<SettingsView> {
  const [current, global, fields] = await Promise.all([
    config ?? deps.config.getProject(projectKey),
    deps.config.getGlobal(),
    deps.jira.getFields().catch(() => []),
  ]);
  return {
    config: current,
    fields: fields.filter((f) => AC_FIELD_ID.test(f.id)),
    detectedAcFieldId: global?.acFieldId ?? null,
  };
}

export async function getProjectSettings(
  deps: SettingsDeps,
  projectKey: string,
): Promise<SettingsResult> {
  if (!(await isAdmin(deps, projectKey))) return { ok: false, reason: 'forbidden' };
  return { ok: true, settings: await view(deps, projectKey) };
}

export async function updateProjectSettings(
  deps: SettingsDeps,
  projectKey: string,
  input: unknown,
): Promise<SettingsResult> {
  if (!(await isAdmin(deps, projectKey))) return { ok: false, reason: 'forbidden' };
  const checked = validateProjectSettings(input, await deps.config.getProject(projectKey));
  if (!checked.ok) return { ok: false, reason: 'invalid', errors: checked.errors };
  const gate = checked.config.releaseGate;
  if (gate.enabled) {
    const ids = await deps.statuses.projectStatusIds(projectKey, gate.targetStatus);
    if (!ids.length) return { ok: false, reason: 'invalid', errors: ['target-status'] };
    gate.targetStatusIds = ids;
  } else delete gate.targetStatusIds;
  await deps.config.setProject(projectKey, checked.config);
  return { ok: true, settings: await view(deps, projectKey, checked.config) };
}
