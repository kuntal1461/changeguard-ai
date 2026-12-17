import { describe, expect, it } from 'vitest';
import { createBitbucketCommitFiles, type FetchLike } from './commit-files';

const TOKEN = 'ATCTT3xFfGN0abcdefghijklmnop';
const page = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body });

describe('createBitbucketCommitFiles', () => {
  it('reads new paths, old paths for deletions, follows next pages and sends the token', async () => {
    const calls: Array<{ url: string; auth: string | undefined }> = [];
    const fetchFn: FetchLike = async (url, init) => {
      calls.push({ url, auth: init.headers['Authorization'] });
      return calls.length === 1
        ? page({
            values: [
              { new: { path: 'src/payment/Rounding.java' } },
              { new: null, old: { path: 'old/Gone.java' } },
            ],
            next: 'https://api.bitbucket.org/2.0/repositories/ws/repo/diffstat/7a8b9c0?page=2',
          })
        : page({ values: [{ new: { path: 'src/payment/LimitValidator.java' } }] });
    };
    const files = await createBitbucketCommitFiles(TOKEN, fetchFn).filesFor('ws/repo', '7a8b9c0');
    expect(files).toEqual([
      'src/payment/Rounding.java',
      'old/Gone.java',
      'src/payment/LimitValidator.java',
    ]);
    expect(calls[0]).toEqual({
      url: 'https://api.bitbucket.org/2.0/repositories/ws/repo/diffstat/7a8b9c0?pagelen=100',
      auth: `Bearer ${TOKEN}`,
    });
  });

  it('rejects odd repository names or SHAs, and does not follow next links to other hosts', async () => {
    const port = createBitbucketCommitFiles(TOKEN, async () =>
      page({ values: [{ new: { path: 'a.java' } }], next: 'https://evil.example/x' }),
    );
    await expect(port.filesFor('ws/repo?x=1', 'abcdef1')).rejects.toThrow();
    await expect(port.filesFor('ws/repo', 'not-a-sha')).rejects.toThrow();
    expect(await port.filesFor('ws/repo', 'abcdef1')).toEqual(['a.java']);
  });

  it('throws on an HTTP error', async () => {
    const port = createBitbucketCommitFiles(TOKEN, async () => page({}, false, 403));
    await expect(port.filesFor('ws/repo', 'abcdef1')).rejects.toThrow('403');
  });

  it('refuses a token that is not one line of printable text, without echoing it', async () => {
    const port = createBitbucketCommitFiles('cd "/Users/x/repo "\nforge deploy', async () =>
      page({}),
    );
    const err = await port.filesFor('ws/repo', 'abcdef1').catch((e: Error) => e);
    expect(String(err)).toContain('not a valid access token');
    expect(String(err)).not.toContain('Users');
  });

  it('does not pass on fetch errors, which may echo headers', async () => {
    const port = createBitbucketCommitFiles(TOKEN, async () => {
      throw new TypeError(`Headers.append: "Bearer ${TOKEN}" is invalid`);
    });
    const err = await port.filesFor('ws/repo', 'abcdef1').catch((e: Error) => e);
    expect(String(err)).not.toContain(TOKEN);
  });
});
