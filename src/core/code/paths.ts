/**
 * Path patterns for code classification (FR-12, architecture.md "Step 7"): minor paths
 * (tests, docs, CI) and high-risk paths (R14). A small glob dialect, no dependencies:
 * `**` any folders, `*` within one name, `?` one character; a pattern without "/" matches
 * at any depth (like .gitignore); a trailing "/" means the whole folder. Pure.
 */
import type { CodeClass } from '../types';

const stripLead = (s: string) => s.replace(/^\.?\//, '');

export function globToRegExp(pattern: string): RegExp {
  let p = stripLead(pattern.trim());
  if (p.endsWith('/')) p += '**';
  if (!p.includes('/')) p = `**/${p}`;
  let re = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    if (p.startsWith('**/', i)) {
      re += '(?:.*/)?';
      i += 2;
    } else if (p.startsWith('/**', i) && i + 3 === p.length) {
      re += '(?:/.*)?';
      i += 2;
    } else if (p.startsWith('**', i)) {
      re += '.*';
      i += 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

const cache = new Map<string, RegExp>();
const compiled = (pattern: string) => {
  let re = cache.get(pattern);
  if (!re) cache.set(pattern, (re = globToRegExp(pattern)));
  return re;
};

export function matchesAny(path: string, patterns: readonly string[]): boolean {
  const p = stripLead(path);
  return patterns.some((pattern) => compiled(pattern).test(p));
}

export interface FileClassification {
  class: CodeClass;
  highRisk: boolean;
  highRiskFiles: string[];
}

/**
 * Minor when every file matches a minor path; otherwise material. Unknown file lists
 * (undefined) are material; an empty list (nothing changed) is minor.
 */
export function classifyFiles(
  files: readonly string[] | undefined,
  minorPaths: readonly string[],
  highRiskPaths: readonly string[],
): FileClassification {
  if (files === undefined) return { class: 'material', highRisk: false, highRiskFiles: [] };
  const highRiskFiles = files.filter((f) => matchesAny(f, highRiskPaths));
  return {
    class: files.every((f) => matchesAny(f, minorPaths)) ? 'minor' : 'material',
    highRisk: highRiskFiles.length > 0,
    highRiskFiles,
  };
}
