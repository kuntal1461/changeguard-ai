/**
 * Step 2 of the change engine (architecture.md "Step 2: normalise", FR-2).
 * Flattens Atlassian Document Format (ADF) to plain text, one line per paragraph
 * or list item, and turns multi-value fields into sorted lists. Pure.
 */
import type { TrackedFields } from '../types';

interface AdfNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

/** Raw field values as Jira returns them (ADF or strings, option objects). */
export interface RawTrackedFields {
  summary?: unknown;
  description?: unknown;
  acceptanceCriteria?: unknown;
  components?: unknown;
  fixVersions?: unknown;
  priority?: unknown;
  labels?: unknown;
}

const isNode = (v: unknown): v is AdfNode => typeof v === 'object' && v !== null;
const cleanLine = (s: string) => s.replace(/[ \t\u00a0]+/g, ' ').trim();
const attr = (n: AdfNode, key: string) => {
  const v = n.attrs?.[key];
  return typeof v === 'string' ? v : '';
};

/** Inline content → text; hard breaks become "\n". */
function inlineText(nodes: AdfNode[] | undefined): string {
  let out = '';
  for (const n of nodes ?? []) {
    switch (n.type) {
      case 'text':
        out += n.text ?? '';
        break;
      case 'hardBreak':
        out += '\n';
        break;
      case 'mention': {
        const name = attr(n, 'text');
        out += name && !name.startsWith('@') ? `@${name}` : name;
        break;
      }
      case 'emoji':
        out += attr(n, 'text') || attr(n, 'shortName');
        break;
      case 'inlineCard':
        out += attr(n, 'url');
        break;
      case 'date':
        out += attr(n, 'timestamp');
        break;
      case 'status':
        out += attr(n, 'text');
        break;
      default:
        out += inlineText(n.content);
    }
  }
  return out;
}

/** Block content → lines (not yet cleaned). */
function blockLines(nodes: AdfNode[] | undefined, indent: string): string[] {
  const lines: string[] = [];
  for (const n of nodes ?? []) {
    switch (n.type) {
      case 'paragraph':
      case 'heading':
      case 'codeBlock':
        lines.push(
          ...inlineText(n.content)
            .split('\n')
            .map((l) => indent + cleanLine(l)),
        );
        break;
      case 'bulletList':
      case 'orderedList': {
        const start = typeof n.attrs?.order === 'number' ? n.attrs.order : 1;
        (n.content ?? []).forEach((item, i) => {
          const marker = n.type === 'bulletList' ? '- ' : `${start + i}. `;
          const [first, ...rest] = blockLines(item.content, '').filter((l) => l.trim() !== '');
          if (first === undefined) return;
          lines.push(indent + marker + first);
          lines.push(...rest.map((l) => indent + '  ' + l));
        });
        break;
      }
      case 'table':
        for (const row of n.content ?? []) {
          const cells = (row.content ?? []).map((cell) =>
            blockLines(cell.content, '').map(cleanLine).filter(Boolean).join(' '),
          );
          lines.push(indent + cells.join(' | '));
        }
        break;
      default:
        if (n.content) lines.push(...blockLines(n.content, indent));
        else if (n.text) lines.push(indent + cleanLine(n.text));
    }
  }
  return lines;
}

/** Lines are already cleaned (leading spaces are list nesting only); drop empty ones. */
function tidy(lines: string[]): string {
  return lines.filter((l) => l.trim() !== '').join('\n');
}

/** ADF document (or plain string) → plain text, one line per paragraph or list item. */
export function adfToText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string')
    return tidy(value.replace(/\r\n?/g, '\n').split('\n').map(cleanLine));
  if (!isNode(value)) return '';
  return tidy(blockLines(value.type === 'doc' ? value.content : [value], ''));
}

function nameOf(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (isNode(v)) {
    const o = v as Record<string, unknown>;
    for (const key of ['name', 'value']) {
      const s = o[key];
      if (typeof s === 'string') return s.trim();
    }
  }
  return '';
}

/** Multi-value field (strings or option objects) → sorted, unique, non-empty names. */
export function normaliseList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(nameOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Raw Jira field values → normalised tracked fields (the input to hashing and diffing). */
export function normaliseFields(raw: RawTrackedFields): Required<TrackedFields> {
  return {
    summary: adfToText(raw.summary),
    description: adfToText(raw.description),
    acceptanceCriteria: adfToText(raw.acceptanceCriteria),
    components: normaliseList(raw.components),
    fixVersions: normaliseList(raw.fixVersions),
    priority: nameOf(raw.priority),
    labels: normaliseList(raw.labels),
  };
}
