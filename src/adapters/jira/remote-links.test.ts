import { describe, expect, it } from 'vitest';
import { remoteLinkBody } from './remote-links';

describe('remoteLinkBody', () => {
  it('sends a stable global id so a repeated confirm updates the same link', () => {
    expect(
      remoteLinkBody({
        globalId: 'changeguard:commit:w/r:abc',
        url: 'https://bitbucket.org/w/r/commits/abc',
        title: 'Commit abc1234',
        summary: 'Fix rounding',
      }),
    ).toEqual({
      globalId: 'changeguard:commit:w/r:abc',
      application: { type: 'com.changeguard.code', name: 'ChangeGuard' },
      object: {
        url: 'https://bitbucket.org/w/r/commits/abc',
        title: 'Commit abc1234',
        summary: 'Fix rounding',
      },
    });
  });
});
