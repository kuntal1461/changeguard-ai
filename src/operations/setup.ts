/** First-run detection (FR-5, T-1601): find the acceptance criteria field by name and remember it. */
import type { GlobalConfig } from '../adapters/storage/config';
import { AC_FIELD_NAMES } from '../shared/config/defaults';
import type { TrackingDeps } from './deps';

/** Re-check for the field at most once a day, so a field added later is still picked up. */
const RECHECK_MS = 24 * 60 * 60 * 1000;

export async function ensureSetup(
  deps: Pick<TrackingDeps, 'jira' | 'config' | 'now'>,
): Promise<GlobalConfig> {
  const saved = await deps.config.getGlobal();
  const now = deps.now();
  if (saved?.acFieldId) return saved;
  if (saved?.detectedAt && Date.parse(now) - Date.parse(saved.detectedAt) < RECHECK_MS)
    return saved;
  const fields = await deps.jira.getFields();
  const ac = fields.find((f) => AC_FIELD_NAMES.includes(f.name.trim().toLowerCase()));
  const next: GlobalConfig = { ...(ac ? { acFieldId: ac.id } : {}), detectedAt: now };
  await deps.config.setGlobal(next);
  return next;
}
