/**
 * Step 4 of the change engine (FR-5, architecture.md "Step 4: classify"):
 * each changed field or AC item is cosmetic, editorial or material, by rules 1–6 in order.
 * Priority and labels are recorded but never make evidence stale (always editorial).
 * Word lists and the threshold come in as config (shared/config in production). Pure.
 */
import type { FieldDiff } from '../types';
import type { TextDiff } from './diff';
import { numberChange } from './numbers';
import { wordSimilarity } from './similarity';

export interface ClassifyConfig {
  conditionWords: readonly string[];
  weakObligation: readonly string[];
  strongObligation: readonly string[];
  /** Rule 6: word similarity at or above this is editorial (0.9). */
  editorialSimilarity: number;
}

const NEVER_STALE = new Set(['priority', 'labels']);
const STRUCTURAL = new Set(['components', 'fixVersions']);

/** Rule 1 comparison: lower-case, no whitespace, no punctuation. */
const squash = (s: string) => s.toLowerCase().replace(/[\s\p{P}]/gu, '');

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

function countWord(text: string, word: string): number {
  const base = `(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`;
  // "not" also counts contractions and "cannot"
  const pattern =
    word.toLowerCase() === 'not'
      ? `${base}|n['’]t(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])cannot(?![\\p{L}\\p{N}])`
      : base;
  return text.match(new RegExp(pattern, 'giu'))?.length ?? 0;
}

/** "+exempt", "-only" for condition words whose count changed. */
function conditionChange(before: string, after: string, words: readonly string[]): string[] {
  const out: string[] = [];
  for (const w of words) {
    const diff = countWord(after, w) - countWord(before, w);
    if (diff > 0) out.push(`+${w}`);
    if (diff < 0) out.push(`-${w}`);
  }
  return out;
}

/** "should → must" when a word from one strength group was replaced by one from the other. */
function obligationChange(before: string, after: string, cfg: ClassifyConfig): string | undefined {
  const delta = (w: string) => countWord(after, w) - countWord(before, w);
  const groups = [cfg.weakObligation, cfg.strongObligation];
  for (const [from, to] of [groups, [...groups].reverse()] as const) {
    const removed = from!.find((w) => delta(w) < 0);
    const added = to!.find((w) => delta(w) > 0);
    if (removed && added) return `${removed} → ${added}`;
  }
  return undefined;
}

export function classifyChange(diff: TextDiff, cfg: ClassifyConfig): FieldDiff {
  const head: FieldDiff = {
    field: diff.field,
    ...(diff.acId ? { acId: diff.acId } : {}),
    class: 'editorial',
  };
  if (NEVER_STALE.has(diff.field)) return head;

  const { before, after } = diff;
  const numbers = numberChange(before, after);
  const conditions = conditionChange(before, after, cfg.conditionWords);
  const obligation = obligationChange(before, after, cfg);
  const detail: FieldDiff = {
    ...head,
    ...(numbers ? { numbers: numbers.pairs } : {}),
    ...(conditions.length ? { conditions } : {}),
    ...(obligation ? { obligation } : {}),
    ...(numbers?.removedRaw.length ? { removedValues: numbers.removedRaw } : {}),
  };

  // 1. cosmetic (the number check stops "1.5" vs "15" looking equal once dots are gone)
  if (!numbers && squash(before) === squash(after)) return { ...head, class: 'cosmetic' };
  // 2–4. numbers, condition words, obligation strength
  if (numbers || conditions.length || obligation) return { ...detail, class: 'material' };
  // 5. AC item added or removed; components or fix versions changed
  if ((diff.acId && diff.kind !== 'changed') || STRUCTURAL.has(diff.field))
    return { ...detail, class: 'material' };
  // 6. similarity
  return {
    ...detail,
    class: wordSimilarity(before, after) >= cfg.editorialSimilarity ? 'editorial' : 'material',
  };
}

export const classifyAll = (diffs: readonly TextDiff[], cfg: ClassifyConfig): FieldDiff[] =>
  diffs.map((d) => classifyChange(d, cfg));
