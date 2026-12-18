import { describe, expect, it } from 'vitest';
import {
  createGraphConnector,
  FINDING_OBJECT_TYPE,
  GraphWriteFailed,
  toDocumentObject,
  type ConnectorClient,
  type FindingObject,
} from './connector';

const FINDING: FindingObject = {
  id: 'changeguard-finding-10008',
  issueId: '10008',
  title: 'PAY-8: QA sign-off out of date',
  text: 'ChangeGuard: …',
  url: 'https://example.atlassian.net/browse/PAY-8',
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T11:00:00.000Z',
  sequence: 1,
  readers: ['acc-1', 'acc-2'],
};

class Client implements ConnectorClient {
  set: unknown[] = [];
  deleted: unknown[] = [];
  setResult: Awaited<ReturnType<ConnectorClient['setObjects']>> = { success: true, results: {} };
  deleteResult = { success: true } as { success: boolean; error?: string };
  async setObjects(request: Parameters<ConnectorClient['setObjects']>[0]) {
    this.set.push(request);
    return this.setResult;
  }
  async deleteObjectsByExternalId(
    request: Parameters<ConnectorClient['deleteObjectsByExternalId']>[0],
  ) {
    this.deleted.push(request);
    return this.deleteResult;
  }
}

describe('toDocumentObject', () => {
  it('grants only the listed accounts, never the whole workspace', () => {
    const o = toDocumentObject(FINDING);
    expect(o.permissions).toEqual([
      {
        accessControls: [
          {
            principals: [
              { type: 'USER', atlassianAccountId: 'acc-1' },
              { type: 'USER', atlassianAccountId: 'acc-2' },
            ],
          },
        ],
      },
    ]);
    expect(JSON.stringify(o)).not.toMatch(/ATLASSIAN_WORKSPACE|EVERYONE/);
  });

  it('links the finding to its Jira issue and carries the plain text', () => {
    const o = toDocumentObject(FINDING);
    expect(o.associations?.set).toEqual([{ associationType: 'issueIdOrKeys', values: ['10008'] }]);
    expect(o['atlassian:document'].content).toEqual({ mimeType: 'text/plain', text: FINDING.text });
    expect(o).toMatchObject({ id: FINDING.id, displayName: FINDING.title, url: FINDING.url });
  });

  it('refuses an object nobody may read', () => {
    expect(() => toDocumentObject({ ...FINDING, readers: [] })).toThrow(GraphWriteFailed);
  });
});

describe('createGraphConnector', () => {
  it('sends one object with the connection id', async () => {
    const client = new Client();
    await createGraphConnector(client).upsert('conn-1', FINDING);
    expect(client.set).toEqual([
      expect.objectContaining({ connectionId: 'conn-1', objects: [expect.any(Object)] }),
    ]);
  });

  it('treats a rejected object or a failed call as an error', async () => {
    const client = new Client();
    client.setResult = {
      success: true,
      results: { rejected: [{ errors: [{ message: 'bad principal' }] }] },
    };
    await expect(createGraphConnector(client).upsert('c', FINDING)).rejects.toThrow(
      /bad principal/,
    );
    client.setResult = { success: false, error: 'forbidden' };
    await expect(createGraphConnector(client).upsert('c', FINDING)).rejects.toThrow(/forbidden/);
  });

  it('deletes by external id and skips an empty list', async () => {
    const client = new Client();
    const port = createGraphConnector(client);
    await port.remove('c', []);
    expect(client.deleted).toEqual([]);
    await port.remove('c', ['changeguard-finding-1']);
    expect(client.deleted).toEqual([
      {
        connectionId: 'c',
        objectType: FINDING_OBJECT_TYPE,
        externalIds: ['changeguard-finding-1'],
      },
    ]);
    client.deleteResult = { success: false, error: 'nope' };
    await expect(port.remove('c', ['x'])).rejects.toThrow(/nope/);
  });
});
