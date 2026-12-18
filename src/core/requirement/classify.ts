/**
 * Step 4 of the change engine (FR-5, architecture.md "Step 4: classify"):
 * each changed field or AC item is cosmetic, editorial or material, by rules 1–6 in order.
 * Priority and labels are recorded but never make evidence stale (always editorial).
 * Word lists and the threshold come in as config (shared/config in production). Pure.
 */
import type { FieldDiff } from '../types';
import type { TextDiff } from './diff';
import { numberChange } from './numbers';
import { words, wordSimilarity } from './similarity';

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

/** Optimal string alignment distance, stopping early once it exceeds 1. */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) || // substitution
    restA.slice(1) === restB || // deletion
    restA === restB.slice(1) || // insertion
    (restA.length >= 2 &&
      restA[0] === restB[1] &&
      restA[1] === restB[0] &&
      restA.slice(2) === restB.slice(2)) // swap
  );
}

/**
 * Rule 1 refinement (typo fix): same words in the same order, except at most two words of
 * five or more letters that are each one edit apart ("dialy" → "daily"). Only reached when
 * no number, condition word or obligation word changed.
 */
function isTypoFix(before: string, after: string): boolean {
  const a = words(before);
  const b = words(after);
  if (a.length !== b.length) return false;
  let typos = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const x = a[i]!;
    const y = b[i]!;
    if (x.length < 5 || y.length < 5 || !withinOneEdit(x, y) || ++typos > 2) return false;
  }
  return true;
}

export function classifyChange(diff: TextDiff, cfg: ClassifyConfig): FieldDiff {
  const head: FieldDiff = {
    field: diff.field,
    ...(diff.acId ? { acId: diff.acId } : {}),
    class: 'editorial',
  };
  if (NEVER_STALE.has(diff.field)) return head;
  // 5 (early). Components and fix versions are names, not amounts: material, with no number,
  // condition or obligation reading ("2.4" is a version, not a changed number).
  if (STRUCTURAL.has(diff.field)) return { ...head, class: 'material' };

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
  // 1b. a spelling fix of one or two longer words
  if (diff.kind === 'changed' && isTypoFix(before, after)) return { ...head, class: 'cosmetic' };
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
