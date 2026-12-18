/**
 * First-run detection (FR-5, T-1601, T-1604): find the acceptance criteria field by name and
 * remember it, remember tracked projects, and read an issue with the AC field its project uses.
 * Nothing here may stop the first tracked change on a site with no setup at all.
 */
import type { FieldInfo, IssueData } from '../adapters/jira/issues';
import type { GlobalConfig } from '../adapters/storage/config';
import type { ProjectConfig } from '../core/types';
import { AC_FIELD_NAMES } from '../shared/config/defaults';
import type { TrackingDeps } from './deps';

/** Re-check for the field at most once a day, so a field added later is still picked up. */
const RECHECK_MS = 24 * 60 * 60 * 1000;

/** Words a field name must contain to count as acceptance criteria when no exact name matches. */
const AC_NAME_PART = 'acceptance criteri';

/** The acceptance criteria field: an exact name first, else a name containing the words. Pure. */
export function findAcField(fields: readonly FieldInfo[]): string | undefined {
  const name = (f: FieldInfo) => (typeof f.name === 'string' ? f.name.trim().toLowerCase() : '');
  return (
    fields.find((f) => AC_FIELD_NAMES.includes(name(f)))?.id ??
    fields.find((f) => name(f).includes(AC_NAME_PART))?.id
  );
}

export async function ensureSetup(
  deps: Pick<TrackingDeps, 'jira' | 'config' | 'now' | 'log'>,
): Promise<GlobalConfig> {
  const saved = await deps.config.getGlobal();
  const now = deps.now();
  if (saved?.acFieldId) return saved;
  if (saved?.detectedAt && Date.parse(now) - Date.parse(saved.detectedAt) < RECHECK_MS)
    return saved;
  let fields: FieldInfo[];
  try {
    fields = await deps.jira.getFields();
  } catch (err) {
    // Tracking works without the field (summary and description): carry on, try again next time.
    deps.log?.(`ChangeGuard: acceptance criteria field not checked (${String(err)})`);
    return saved ?? {};
  }
  const ac = findAcField(fields);
  // Keep everything else (e.g. projectKeys): this only refreshes the field detection.
  const next: GlobalConfig = { ...saved, ...(ac ? { acFieldId: ac } : {}), detectedAt: now };
  await deps.config.setGlobal(next);
  return next;
}

/** The AC field for a project: the one chosen in its settings, else the one found on the site. */
export function acFieldFor(
  global: Pick<GlobalConfig, 'acFieldId'>,
  project: Pick<ProjectConfig, 'acFieldId'>,
): string | undefined {
  return project.acFieldId || global.acFieldId || undefined;
}

/**
 * Read an issue with its project's settings and the AC field that project uses. The project is
 * only known from the issue, so the issue is read again when the project picked another field.
 */
export async function readTrackedIssue(
  deps: Pick<TrackingDeps, 'jira' | 'config'>,
  global: GlobalConfig,
  idOrKey: string,
): Promise<{ issue: IssueData; project: ProjectConfig; acFieldId?: string }> {
  let issue = await deps.jira.getIssue(idOrKey, global.acFieldId);
  const project = await deps.config.getProject(issue.projectKey);
  const acFieldId = acFieldFor(global, project);
  if (acFieldId !== global.acFieldId) issue = await deps.jira.getIssue(idOrKey, acFieldId);
  return { issue, project, ...(acFieldId ? { acFieldId } : {}) };
}

/** Remember a project as tracked, so code deliveries for its issue keys are linked (idempotent). */
export async function rememberProject(
  deps: Pick<TrackingDeps, 'config'>,
  global: GlobalConfig,
  projectKey: string,
): Promise<void> {
  if (global.projectKeys?.includes(projectKey)) return;
  const latest = (await deps.config.getGlobal()) ?? global;
  if (latest.projectKeys?.includes(projectKey)) return;
  await deps.config.setGlobal({
    ...latest,
    projectKeys: [...(latest.projectKeys ?? []), projectKey],
  });
}
