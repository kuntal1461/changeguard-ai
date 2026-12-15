/**
 * Acceptance criteria → items with stable ids (FR-2, architecture.md "Step 2: normalise").
 * One item per top-level list item, or per Given/When/Then block. Reworded items keep their
 * id when similarity ≥ threshold; unmatched items get new ids; free prose returns
 * undefined so the field is diffed whole. Pure.
 */
import type { AcItem } from '../types';
import { wordSimilarity } from './similarity';

const LIST_ITEM = /^(?:[-*•]|\d+[.)])\s+/;
const BLOCK_START = /^(?:given|scenario)\b/i;
const BLOCK_STEP = /^(?:given|when|then|and|but|scenario)\b/i;

function splitList(lines: string[]): string[] {
  const items: string[][] = [];
  for (const line of lines) {
    const topLevel = !line.startsWith(' ') && LIST_ITEM.test(line);
    if (topLevel) items.push([line.replace(LIST_ITEM, '')]);
    else if (items.length > 0) items[items.length - 1]!.push(line.trim());
    // lines before the first item are a heading ("Acceptance criteria:") and are dropped
  }
  return items.map((parts) => parts.join('\n'));
}

function splitGherkin(lines: string[]): string[] {
  const blocks: string[][] = [];
  for (const line of lines.map((l) => l.trim())) {
    const prev = blocks[blocks.length - 1];
    const prevLine = prev?.[prev.length - 1] ?? '';
    // "Scenario:" followed by "Given" stays one block
    const continuesScenario = /^scenario\b/i.test(prevLine) && /^given\b/i.test(line);
    if (BLOCK_START.test(line) && !continuesScenario) blocks.push([line]);
    else if (prev) prev.push(line);
    else blocks.push([line]);
  }
  return blocks.map((b) => b.join('\n'));
}

/** Normalised AC text → item texts, or null when the criteria are free prose. */
export function splitAcItems(text: string): string[] | null {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];
  if (lines.some((l) => !l.startsWith(' ') && LIST_ITEM.test(l))) return splitList(lines);
  const trimmed = lines.map((l) => l.trim());
  if (trimmed.some((l) => BLOCK_START.test(l)) && trimmed.every((l) => BLOCK_STEP.test(l))) {
    return splitGherkin(lines);
  }
  return null;
}

const idNumber = (id: string) => Number(/^AC-(\d+)$/.exec(id)?.[1] ?? 0);

/**
 * Match new item texts to the previous items: the most similar pairs first (≥ threshold),
 * each old id used once; unmatched items get the next free number (removed ids are never reused).
 */
export function assignAcIds(
  texts: string[],
  previous: AcItem[] | undefined,
  threshold: number,
): AcItem[] {
  const old = previous ?? [];
  const pairs: { n: number; o: number; score: number }[] = [];
  texts.forEach((text, n) =>
    old.forEach((item, o) => {
      const score = wordSimilarity(text, item.text);
      if (score >= threshold) pairs.push({ n, o, score });
    }),
  );
  // best score first; ties go to the pair whose positions are closest, then to the earlier item
  pairs.sort((a, b) => b.score - a.score || Math.abs(a.n - a.o) - Math.abs(b.n - b.o) || a.n - b.n);

  const ids = new Array<string | undefined>(texts.length);
  const usedOld = new Set<number>();
  for (const { n, o } of pairs) {
    if (ids[n] !== undefined || usedOld.has(o)) continue;
    ids[n] = old[o]!.id;
    usedOld.add(o);
  }

  let next = Math.max(0, ...old.map((i) => idNumber(i.id))) + 1;
  return texts.map((text, n) => ({ id: ids[n] ?? `AC-${next++}`, text }));
}

/** Normalised AC text → items with ids, or undefined for prose (whole-field diff). */
export function buildAcItems(
  text: string,
  previous: AcItem[] | undefined,
  threshold: number,
): AcItem[] | undefined {
  const texts = splitAcItems(text);
  return texts === null ? undefined : assignAcIds(texts, previous, threshold);
}
