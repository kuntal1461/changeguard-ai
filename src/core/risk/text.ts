/** Small wording helpers for rule reasons. Plain language, no jargon. Pure. */

/** "A", "A and B", "A, B and C". */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';

/** A sentence ends at . ! ? or a new line, but not at the dot inside a number like 2.5. */
function isBoundary(text: string, i: number): boolean {
  const c = text[i];
  if (c === undefined || !/[.!?\n]/.test(c)) return false;
  return !(c === '.' && isDigit(text[i - 1]) && isDigit(text[i + 1]));
}

function sentenceStart(text: string, index: number): number {
  let start = index;
  while (start > 0 && !isBoundary(text, start - 1)) start--;
  return start;
}

/** The sentence around `index`, trimmed, without its final stop. */
function sentenceAt(text: string, index: number): string {
  let end = index;
  while (end < text.length && !isBoundary(text, end)) end++;
  return text.slice(sentenceStart(text, index), end).trim();
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The sentence containing `word` (whole word, any case), starting lower-case: "premium customers are exempt". */
export function sentenceWith(text: string, word: string): string | undefined {
  const re = new RegExp(
    `(?<![\\p{L}\\p{N}])${word.replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`,
    'iu',
  );
  const m = re.exec(text);
  return m ? lowerFirst(sentenceAt(text, m.index)) : undefined;
}

const FILLER = /(?:^|\s)(?:is|are|was|were|be|of|at|to|by|=|:|₹|\$|€|£|¥|rs\.?|inr|usd|eur|gbp)$/iu;

/** Words before `raw` in its sentence, as a subject: "Maximum transaction amount". */
export function subjectBefore(text: string, raw: string): string | undefined {
  const index = text.indexOf(raw);
  if (index < 0) return undefined;
  let subject = text.slice(sentenceStart(text, index), index).trim();
  for (let prev = ''; prev !== subject;) {
    prev = subject;
    subject = subject
      .replace(/[₹$€£¥]$/u, '')
      .trim()
      .replace(FILLER, '')
      .trim();
  }
  return subject ? upperFirst(subject) : undefined;
}
