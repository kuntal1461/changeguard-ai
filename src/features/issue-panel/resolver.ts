/**
 * Backend for the issue panel. M0: a hello response so we can prove deploy + install work (T-0102).
 * From M3 this calls operations/get-change-impact.ts (docs/folder-structure.md §6).
 */
import Resolver from '@forge/resolver';
import { copy } from '../../shared/copy';

export interface HelloResponse {
  message: string;
  detail: string | null;
}

export function helloFor(issueKey: string | undefined): HelloResponse {
  return {
    message: copy.panel.hello,
    detail: issueKey ? copy.panel.trackingFor(issueKey) : null,
  };
}

const resolver = new Resolver();

resolver.define('getHello', ({ context }) => {
  const issueKey = (context?.extension as { issue?: { key?: string } } | undefined)?.issue?.key;
  return helloFor(issueKey);
});

export const panelResolver = resolver.getDefinitions();
