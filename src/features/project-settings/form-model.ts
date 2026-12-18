/**
 * Project settings ↔ the settings form (T-1103). The form shows one comma-separated status list
 * per sign-off role, weights as text and path patterns one per line. Pure, so the round trip is
 * tested without a UI. The server validates again (operations/update-project-settings.ts).
 */
import { roleLabel } from '../../core/summary/property-summary';
import type { EvidenceKind } from '../../core/types';
import type { ProjectConfigWithPolicy } from '../../operations/severity-policy';
import {
  SIGN_OFF_KINDS,
  type ProjectSettingsInput,
} from '../../operations/update-project-settings';
import { RULES } from '../../shared/config/defaults';

export interface SettingsForm {
  /** Sign-off role → "QA Approved, QA Passed". */
  statuses: Record<EvidenceKind, string>;
  /** "" means automatic. */
  acFieldId: string;
  /** Rule id → weight as typed. */
  weights: Record<string, string>;
  minorPaths: string;
  highRiskPaths: string;
  gateEnabled: boolean;
  gateTargetStatus: string;
  gateAllowOverride: boolean;
  autoCommentHighRisk: boolean;
}

/** Status names are stored lower-case (matching ignores case); show them in title case. */
const ACRONYMS = new Set(['qa', 'po', 'uat', 'ui', 'ux', 'pr']);
const titleCase = (s: string) =>
  s
    .split(' ')
    .map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

export function toForm(config: ProjectConfigWithPolicy): SettingsForm {
  const statuses = Object.fromEntries(SIGN_OFF_KINDS.map((k) => [k, ''])) as Record<
    EvidenceKind,
    string
  >;
  for (const kind of SIGN_OFF_KINDS) {
    statuses[kind] = Object.entries(config.statusMap)
      .filter(([, k]) => k === kind)
      .map(([name]) => titleCase(name))
      .join(', ');
  }
  return {
    statuses,
    acFieldId: config.acFieldId ?? '',
    weights: Object.fromEntries(RULES.map((r) => [r.id, String(config.ruleWeights[r.id] ?? 1)])),
    minorPaths: config.minorPaths.join('\n'),
    highRiskPaths: config.highRiskPaths.join('\n'),
    gateEnabled: config.releaseGate.enabled,
    gateTargetStatus: config.releaseGate.targetStatus,
    gateAllowOverride: config.releaseGate.allowOverride,
    autoCommentHighRisk: config.autoCommentHighRisk === true,
  };
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** A typed weight; anything that is not a number is sent as null, which the server rejects. */
const weight = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) ? n : null;
};

export function fromForm(form: SettingsForm): ProjectSettingsInput {
  const statusMap: Record<string, EvidenceKind> = {};
  for (const kind of SIGN_OFF_KINDS) {
    for (const name of (form.statuses[kind] ?? '').split(',')) {
      const key = name.trim().toLowerCase();
      // A status listed under two roles is sent as both; the server rejects the clash.
      if (key) statusMap[statusMap[key] && statusMap[key] !== kind ? `${key} ` : key] = kind;
    }
  }
  return {
    statusMap,
    acFieldId: form.acFieldId || null,
    ruleWeights: Object.fromEntries(
      Object.entries(form.weights).map(([id, w]) => [id, weight(w) as number]),
    ),
    minorPaths: lines(form.minorPaths),
    highRiskPaths: lines(form.highRiskPaths),
    releaseGate: {
      enabled: form.gateEnabled,
      targetStatus: form.gateTargetStatus,
      allowOverride: form.gateAllowOverride,
    },
    autoCommentHighRisk: form.autoCommentHighRisk,
  };
}

/** Role names for the status inputs, in form order. */
export const roleRows = (): Array<{ kind: EvidenceKind; label: string }> =>
  SIGN_OFF_KINDS.map((kind) => ({ kind, label: roleLabel(kind) }));
