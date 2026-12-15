/**
 * Step 3 of the change engine (FR-5, architecture.md "Step 3: diff"):
 * a line diff per field and per AC item, then a word diff inside changed lines.
 * The panel draws removed spans struck through and added spans highlighted. Pure.
 */
import type { AcItem, TrackedField, TrackedFields } from '../types';
import { FIELD_ORDER } from './snapshot';

export type SpanOp = 'same' | 'removed' | 'added';
export interface Span {
  op: SpanOp;
  text: string;
}

export type LineChange =
  | { op: 'same'; before: string; after: string }
  | { op: 'removed'; before: string }
  | { op: 'added'; after: string }
  | { op: 'changed'; before: string; after: string; spans: Span[] };

export interface TextDiff {
  field: TrackedField;
  /** Set when the diff is for one acceptance-criteria item. */
  acId?: string;
  kind: 'added' | 'removed' | 'changed';
  before: string;
  after: string;
  lines: LineChange[];
}

export interface VersionText {
  fields: TrackedFields;
  acItems?: AcItem[];
}

/** Words, whole numbers (1,00,000 · 2.5), single symbols and whitespace runs. */
export function tokens(text: string): string[] {
  return text.match(/\s+|\p{N}+(?:[.,]\p{N}+)*|[\p{L}\p{M}]+|[^\s\p{L}\p{M}\p{N}]/gu) ?? [];
}

type Op<T> = { op: SpanOp; value: T };

/** LCS edit script; on ties a removal comes before an addition. */
function editScript<T>(a: readonly T[], b: readonly T[]): Op<T>[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: Op<T>[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      out.push({ op: 'same', value: a[i]! });
      i++;
      j++;
    } else if (j >= m || (i < n && dp[i + 1]![j]! >= dp[i]![j + 1]!)) {
      out.push({ op: 'removed', value: a[i++]! });
    } else {
      out.push({ op: 'added', value: b[j++]! });
    }
  }
  return out;
}

/** Word-level spans; neighbouring tokens with the same op are merged. */
export function wordDiff(before: string, after: string): Span[] {
  const spans: Span[] = [];
  for (const { op, value } of editScript(tokens(before), tokens(after))) {
    const last = spans[spans.length - 1];
    if (last && last.op === op) last.text += value;
    else spans.push({ op, text: value });
  }
  return spans;
}

const splitLines = (text: string) => (text === '' ? [] : text.split('\n'));

/** Line-level diff; a run of removed lines followed by added lines is paired as "changed". */
export function lineDiff(before: string, after: string): LineChange[] {
  const out: LineChange[] = [];
  let removed: string[] = [];
  let added: string[] = [];
  const flush = () => {
    const pairs = Math.min(removed.length, added.length);
    for (let k = 0; k < pairs; k++) {
      out.push({
        op: 'changed',
        before: removed[k]!,
        after: added[k]!,
        spans: wordDiff(removed[k]!, added[k]!),
      });
    }
    for (const line of removed.slice(pairs)) out.push({ op: 'removed', before: line });
    for (const line of added.slice(pairs)) out.push({ op: 'added', after: line });
    removed = [];
    added = [];
  };
  for (const { op, value } of editScript(splitLines(before), splitLines(after))) {
    if (op === 'removed') removed.push(value);
    else if (op === 'added') added.push(value);
    else {
      flush();
      out.push({ op: 'same', before: value, after: value });
    }
  }
  flush();
  return out;
}

const asText = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value.join('\n') : (value ?? '');

function textDiff(
  field: TrackedField,
  before: string,
  after: string,
  acId?: string,
): TextDiff | null {
  if (before === after) return null;
  const kind = before === '' ? 'added' : after === '' ? 'removed' : 'changed';
  return { field, ...(acId ? { acId } : {}), kind, before, after, lines: lineDiff(before, after) };
}

function diffAcItems(before: AcItem[], after: AcItem[]): TextDiff[] {
  const old = new Map(before.map((i) => [i.id, i.text]));
  const now = new Set(after.map((i) => i.id));
  const out: TextDiff[] = [];
  for (const item of after) {
    const d = textDiff('acceptanceCriteria', old.get(item.id) ?? '', item.text, item.id);
    if (d) out.push(d);
  }
  for (const item of before) {
    if (!now.has(item.id)) out.push(textDiff('acceptanceCriteria', item.text, '', item.id)!);
  }
  return out;
}

/** Every changed tracked field (AC per item when both versions have items), in field order. */
export function diffVersions(before: VersionText, after: VersionText): TextDiff[] {
  const out: TextDiff[] = [];
  for (const field of FIELD_ORDER) {
    if (field === 'acceptanceCriteria' && before.acItems && after.acItems) {
      out.push(...diffAcItems(before.acItems, after.acItems));
      continue;
    }
    const d = textDiff(field, asText(before.fields[field]), asText(after.fields[field]));
    if (d) out.push(d);
  }
  return out;
}
