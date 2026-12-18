/**
 * Echo values (FR-14, architecture.md "Step 5: find echoes", T-0703), pure part: which values a
 * material requirement change removed, every form to search them in, and whether a found text
 * really still holds one (the matched line). Searching is done by operations/scan-echoes.ts.
 *
 * - Numbers: removed numbers as written, with three digits or more (a removed "30" would match
 *   everywhere). Forms: as written, ungrouped and both groupings ("1,00,000", "100000",
 *   "100,000"), because Jira's index does not reliably treat "1,00,000" and "100000" as the
 *   same token (T-0704, requirements.md P10).
 * - Conditions: a removed condition word plus up to three following words ("except on public
 *   holidays"), when that phrase is gone from the new text. "not" is skipped (a Jira stop word).
 */
import type { RequirementChange } from '../risk/context';
import type { Echo, Version } from '../types';
import { extractNumbers } from '../requirement/numbers';

export const ECHO_CAP = 10;
/** Values searched per version, so a scan stays short. */
export const MAX_ECHO_VALUES = 5;
const MIN_DIGITS = 3;
const PHRASE_WORDS_AFTER = 3;
const LINE_MAX = 200;

export interface EchoValue {
  kind: 'number' | 'phrase';
  /** As written in the old text; shown to people and stored on the echo. */
  value: string;
  /** Every form to search for (the written form first). */
  forms: string[];
}

const unique = (list: readonly string[]) => [...new Set(list)];

const groupWestern = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const groupIndian = (digits: string) => {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${digits.slice(-3)}`;
};

/** "1,00,000" → ["1,00,000", "100000", "100,000"]; grouped forms only from 1,000 up. */
export function numberForms(raw: string): string[] {
  const [int = '', frac] = raw.split('.');
  const digits = int.replace(/,/g, '');
  const tail = frac !== undefined ? `.${frac}` : '';
  const forms = [raw, digits + tail];
  if (digits.length >= 4) forms.push(groupWestern(digits) + tail, groupIndian(digits) + tail);
  return unique(forms);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordPattern = (phrase: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${phrase.trim().split(/\s+/).map(escape).join('\\s+')}(?![\\p{L}\\p{N}])`,
    'iu',
  );

/** Removed condition words, each with up to three following words, gone from `after`. */
export function conditionPhrases(
  before: string,
  after: string,
  removedWords: readonly string[],
): string[] {
  const out: string[] = [];
  for (const word of removedWords) {
    if (word.toLowerCase() === 'not') continue;
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${escape(word).replace(/\s+/g, '\\s+')}` +
        `((?:\\s+[\\p{L}\\p{N}][\\p{L}\\p{N}'’-]*){0,${PHRASE_WORDS_AFTER}})`,
      'giu',
    );
    for (const m of before.matchAll(re)) {
      const phrase = m[0].replace(/\s+/g, ' ').trim();
      if (phrase.split(' ').length < 2) continue;
      if (wordPattern(phrase).test(after)) continue;
      out.push(phrase);
    }
  }
  return unique(out);
}

const digitCount = (raw: string) => raw.replace(/[^0-9]/g, '').length;
const numericValue = (raw: string) => Number(raw.replace(/,/g, ''));

/**
 * The values to look for after a requirement change. `changes` are the classified changes
 * the engine explains (assess context); only material ones count.
 */
export function echoValues(changes: readonly RequirementChange[]): EchoValue[] {
  const out: EchoValue[] = [];
  const seen = new Set<string>();
  const add = (v: EchoValue, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(v);
  };
  const numbers = (list: readonly RequirementChange[]) => {
    for (const c of list) {
      if (c.diff.class !== 'material') continue;
      for (const raw of c.diff.removedValues ?? []) {
        if (digitCount(raw) < MIN_DIGITS) continue;
        add({ kind: 'number', value: raw, forms: numberForms(raw) }, `n:${numericValue(raw)}`);
      }
    }
  };
  // Changes with text (the net change since the sign-off) come first, numbers then phrases;
  // values from in-between steps (no text) only fill what is left of the cap.
  const withText = changes.filter((c) => c.before || c.after);
  numbers(withText);
  for (const c of withText) {
    if (c.diff.class !== 'material') continue;
    const removed = (c.diff.conditions ?? [])
      .filter((x) => x.startsWith('-'))
      .map((x) => x.slice(1));
    for (const phrase of conditionPhrases(c.before, c.after, removed))
      add({ kind: 'phrase', value: phrase, forms: [phrase] }, `p:${phrase.toLowerCase()}`);
  }
  numbers(changes.filter((c) => !c.before && !c.after));
  return out.slice(0, MAX_ECHO_VALUES);
}

/**
 * The changes to take echo values from: the ones the engine explains (since the oldest live
 * sign-off), or, when the issue has no live sign-off, the latest version's own stored diff
 * (numbers only, no text). A re-approved issue explains nothing, so its echoes clear.
 */
export function echoChanges(
  explained: readonly RequirementChange[],
  latest: Version | undefined,
  hasLiveSignOff: boolean,
  /**
   * The versions after the oldest live sign-off, up to the latest. A net comparison misses a
   * value added and removed in between (the sign-off saw no amount, v2 added ₹1,00,000, v3
   * dropped it): each step's stored diff adds what it removed, unless the story holds it again.
   */
  steps: readonly Version[] = [],
  /**
   * The versions a live sign-off approved. A step value counts only when one of them held it:
   * a draft amount nobody signed off (₹40,000 typed and changed again) is not searched.
   */
  signed: readonly Version[] = [],
): RequirementChange[] {
  if (!hasLiveSignOff)
    return (latest?.diffFromPrevious ?? []).map((diff) => ({ diff, before: '', after: '' }));
  const numbersIn = (vs: readonly (Version | undefined)[]) =>
    new Set(vs.flatMap((v) => extractNumbers(versionText(v)).map((n) => numericValue(n.raw))));
  const now = numbersIn([latest]);
  const seen = numbersIn(signed);
  const stepChanges = steps.flatMap((v) =>
    v.diffFromPrevious.map((diff) => ({
      diff: {
        ...diff,
        removedValues: (diff.removedValues ?? []).filter((raw) => {
          const n = numericValue(raw);
          return seen.has(n) && !now.has(n);
        }),
      },
      before: '',
      after: '',
    })),
  );
  return [...explained, ...stepChanges];
}

/** All tracked text of a version, for "does the story still hold this number?". */
function versionText(v: Version | undefined): string {
  const fields = Object.values(v?.fields ?? {}).flatMap((x) => (Array.isArray(x) ? x : [x ?? '']));
  return [...fields, ...(v?.acItems ?? []).map((a) => a.text)].join('\n');
}

/** "Search once per version": the same version with the same values is not searched again. */
export const echoSignature = (version: number, values: readonly EchoValue[]) =>
  `v${version}:${values.map((v) => v.value).join('|')}`;

function shorten(line: string, at: number, length: number): string {
  if (line.length <= LINE_MAX) return line;
  const start = Math.max(
    0,
    Math.min(at - Math.floor((LINE_MAX - length) / 2), line.length - LINE_MAX),
  );
  return `${start > 0 ? '…' : ''}${line.slice(start, start + LINE_MAX - 1).trim()}`;
}

/** The first line of `text` that still holds the value (whole numbers, whole words), quoted short. */
export function matchedLine(text: string, value: EchoValue): string | undefined {
  const target = value.kind === 'number' ? numericValue(value.forms[0]!) : undefined;
  const phrase = value.kind === 'phrase' ? wordPattern(value.value) : undefined;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (phrase) {
      const m = phrase.exec(line);
      if (m) return shorten(line, m.index, m[0].length);
      continue;
    }
    const hit = extractNumbers(line).find((n) => numericValue(n.raw) === target);
    if (hit) return shorten(line, Math.max(0, line.indexOf(hit.raw)), hit.raw.length);
  }
  return undefined;
}

const echoId = (e: Echo) => (e.kind === 'issue' ? `i:${e.key}` : `p:${e.pageId ?? e.title}`);

/** First finding per issue or page wins; at most 10 (storage cap). */
export function mergeEchoes(found: readonly Echo[], cap = ECHO_CAP): Echo[] {
  const seen = new Set<string>();
  const out: Echo[] = [];
  for (const e of found) {
    const id = echoId(e);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(e);
    if (out.length >= cap) break;
  }
  return out;
}

/** Stored echoes whose value is still one the requirement removed (others are out of date). */
export function keepCurrentEchoes(echoes: readonly Echo[], values: readonly EchoValue[]): Echo[] {
  const forms = new Set(values.flatMap((v) => v.forms.map((f) => f.toLowerCase())));
  return echoes.filter((e) => forms.has(e.value.toLowerCase()));
}
