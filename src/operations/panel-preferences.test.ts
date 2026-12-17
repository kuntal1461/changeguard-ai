import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStore } from '../adapters/storage/memory';
import { createPanelPrefsStore } from '../adapters/storage/panel-prefs';
import {
  chooseViewerRole,
  getViewerPrefs,
  isViewerRole,
  setTourDone,
  type PrefsDeps,
} from './panel-preferences';

let kv: MemoryStore;
let deps: PrefsDeps;

beforeEach(() => {
  kv = new MemoryStore();
  deps = { prefs: createPanelPrefsStore(kv), now: () => '2026-12-17T10:00:00Z' };
});

describe('panel preferences (T-0806, T-0807)', () => {
  it('starts with no chosen view and the tour not done', async () => {
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ tourDone: false });
  });

  it('remembers the chosen view per user, and forgets it on "automatic"', async () => {
    await chooseViewerRole(deps, 'u1', 'qa');
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ role: 'qa', tourDone: false });
    expect(await getViewerPrefs(deps, 'u2')).toEqual({ tourDone: false });
    await chooseViewerRole(deps, 'u1', null);
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ tourDone: false });
  });

  it('remembers that the tour was done, and can show it again', async () => {
    await chooseViewerRole(deps, 'u1', 'dev');
    await setTourDone(deps, 'u1', true);
    expect(await kv.get('prefs:u1')).toEqual({ role: 'dev', tourDoneAt: '2026-12-17T10:00:00Z' });
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ role: 'dev', tourDone: true });
    await setTourDone(deps, 'u1', false);
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ role: 'dev', tourDone: false });
  });

  it('ignores a stored role it does not know', async () => {
    await kv.set('prefs:u1', { role: 'admin' });
    expect(await getViewerPrefs(deps, 'u1')).toEqual({ tourDone: false });
    expect(isViewerRole('release')).toBe(true);
    expect(isViewerRole('admin')).toBe(false);
  });
});
