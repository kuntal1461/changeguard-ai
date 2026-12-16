/**
 * Jira REST access. `asUser()` in resolvers and Rovo actions; `asApp()` only in triggers,
 * the code sync and the validator (CLAUDE.md). Every Jira call goes through here.
 */
import { asApp, asUser, type Route } from '@forge/api';

export type Who = 'app' | 'user';

export class JiraError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    detail: string,
  ) {
    super(`Jira ${status} on ${path}: ${detail}`);
    this.name = 'JiraError';
  }
}

export interface JiraRequester {
  json<T>(path: Route, init?: { method?: string; body?: unknown }): Promise<T>;
  send(path: Route, init: { method: string; body?: unknown }): Promise<void>;
}

export function jiraAs(who: Who): JiraRequester {
  const api = who === 'app' ? asApp() : asUser();
  const call = async (path: Route, init?: { method?: string; body?: unknown }) => {
    const res = await api.requestJira(path, {
      method: init?.method ?? 'GET',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    if (!res.ok) throw new JiraError(res.status, String(path), (await res.text()).slice(0, 300));
    return res;
  };
  return {
    async json<T>(path: Route, init?: { method?: string; body?: unknown }) {
      return (await (await call(path, init)).json()) as T;
    },
    async send(path, init) {
      await call(path, init);
    },
  };
}
