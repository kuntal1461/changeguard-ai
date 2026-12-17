/**
 * Backend for the project settings page (T-1103). Runs as the viewing user (asUser). The project
 * comes from the Forge context, never from the payload, and the operation refuses anyone who is
 * not a project admin, so hiding the page is not the only guard.
 */
import Resolver from '@forge/resolver';
import { settingsDeps } from '../../operations/production-deps';
import {
  getProjectSettings,
  updateProjectSettings,
  type SettingsResult,
} from '../../operations/update-project-settings';

export type SettingsResponse = SettingsResult | { ok: false; reason: 'unavailable' };

/** The project key Jira passes to a project settings page. */
export function projectKeyFrom(context: unknown): string | undefined {
  const key = (context as { extension?: { project?: { key?: unknown } } } | undefined)?.extension
    ?.project?.key;
  return typeof key === 'string' && key ? key : undefined;
}

async function guarded(
  projectKey: string | undefined,
  run: (key: string) => Promise<SettingsResult>,
): Promise<SettingsResponse> {
  if (!projectKey) return { ok: false, reason: 'unavailable' };
  try {
    return await run(projectKey);
  } catch (err) {
    console.error(`ChangeGuard settings: could not handle project ${projectKey}`, err);
    return { ok: false, reason: 'unavailable' };
  }
}

export const loadSettings = (context: unknown) =>
  guarded(projectKeyFrom(context), (key) => getProjectSettings(settingsDeps(), key));

export const saveSettings = (context: unknown, payload: unknown) =>
  guarded(projectKeyFrom(context), (key) =>
    updateProjectSettings(
      settingsDeps(),
      key,
      (payload as { settings?: unknown } | undefined)?.settings,
    ),
  );

const resolver = new Resolver();

resolver.define('getSettings', ({ context }) => loadSettings(context));
resolver.define('saveSettings', ({ context, payload }) => saveSettings(context, payload));

export const settingsResolver = resolver.getDefinitions();
