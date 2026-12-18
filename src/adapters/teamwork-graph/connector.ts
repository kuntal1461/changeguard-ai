/**
 * Teamwork Graph connector (T-1502): writes ChangeGuard findings into the graph through the
 * `graph:connector` module and the official SDK (`@forge/teamwork-graph`, setObjects /
 * deleteObjectsByExternalId). The SDK always calls as the app; it needs the connection id that
 * Atlassian hands the app when an admin connects the connector (Connected apps > ChangeGuard >
 * Connections).
 *
 * Access: every object carries one access control listing the Atlassian accounts that may read it
 * (`USER` principals with `atlassianAccountId`, OR'd). Never `ATLASSIAN_WORKSPACE`: a finding is
 * only for people who can open its issue. Docs:
 * developer.atlassian.com/platform/teamwork-graph/connector-reference/object-types-connectors/common-properties-and-shapes/
 *
 * The SDK reports failures in the result instead of throwing; this adapter turns them (and any
 * rejected object) into errors, so callers can log them.
 */
import { graph, type types } from '@forge/teamwork-graph';

/** Object type declared in the manifest's `objectTypes`. */
export const FINDING_OBJECT_TYPE = 'atlassian:document';

/** What the operation hands over; the adapter maps it to the graph's object shape. */
export interface FindingObject {
  /** External id, stable per issue. */
  id: string;
  issueId: string;
  title: string;
  text: string;
  /** Issue URL on the site. */
  url: string;
  createdAt: string;
  updatedAt: string;
  /** Last write wins in the graph: must grow with every write. */
  sequence: number;
  /** Atlassian account ids that may see the object (at least one, at most 500). */
  readers: string[];
}

export interface GraphConnectorPort {
  upsert(connectionId: string, finding: FindingObject): Promise<void>;
  remove(connectionId: string, ids: readonly string[]): Promise<void>;
}

export class GraphWriteFailed extends Error {
  constructor(detail: string) {
    super(`Teamwork Graph write failed: ${detail}`);
    this.name = 'GraphWriteFailed';
  }
}

/** FindingObject → graph document object. Exported for tests. */
export function toDocumentObject(f: FindingObject): types.DocumentObject {
  if (f.readers.length === 0) throw new GraphWriteFailed('no readers');
  return {
    schemaVersion: '1.0',
    id: f.id,
    updateSequenceNumber: f.sequence,
    displayName: f.title,
    description: f.text,
    url: f.url,
    createdAt: f.createdAt,
    lastUpdatedAt: f.updatedAt,
    permissions: [
      {
        accessControls: [
          { principals: f.readers.map((id) => ({ type: 'USER', atlassianAccountId: id })) },
        ],
      },
    ],
    associations: {
      updateSequenceNumber: f.sequence,
      lastUpdatedAt: f.updatedAt,
      set: [{ associationType: 'issueIdOrKeys', values: [f.issueId] }],
    },
    'atlassian:document': {
      type: { category: 'OTHER', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: f.text },
    },
  };
}

/** The two SDK calls the adapter makes (the SDK client in production, a fake in tests). */
export interface ConnectorClient {
  setObjects(request: types.SetObjectsRequest): Promise<{
    success: boolean;
    results?: { rejected?: Array<{ errors?: Array<{ message?: string }> }> };
    error?: string;
  }>;
  deleteObjectsByExternalId(
    request: types.DeleteObjectsByExternalIdRequest,
  ): Promise<{ success: boolean; error?: string }>;
}

export function createGraphConnector(client: ConnectorClient = graph): GraphConnectorPort {
  return {
    async upsert(connectionId, finding) {
      const res = await client.setObjects({
        connectionId,
        objects: [toDocumentObject(finding)],
      });
      const rejected = res.results?.rejected ?? [];
      if (!res.success || rejected.length > 0) {
        const why = rejected
          .flatMap((r) => r.errors ?? [])
          .map((e) => e.message)
          .filter(Boolean)
          .join('; ');
        throw new GraphWriteFailed(res.error ?? (why || 'object rejected'));
      }
    },
    async remove(connectionId, ids) {
      if (ids.length === 0) return;
      const res = await client.deleteObjectsByExternalId({
        connectionId,
        objectType: FINDING_OBJECT_TYPE,
        externalIds: [...ids],
      });
      if (!res.success) throw new GraphWriteFailed(res.error ?? 'delete failed');
    },
  };
}

/** In-memory port for tests: the objects the graph would hold, per connection. */
export class FakeGraphConnector implements GraphConnectorPort {
  readonly objects = new Map<string, FindingObject & { connectionId: string }>();
  upserts = 0;
  removes = 0;
  fail?: Error;

  async upsert(connectionId: string, finding: FindingObject): Promise<void> {
    if (this.fail) throw this.fail;
    toDocumentObject(finding); // same validation as production
    this.upserts++;
    this.objects.set(finding.id, { ...finding, connectionId });
  }

  async remove(_connectionId: string, ids: readonly string[]): Promise<void> {
    if (this.fail) throw this.fail;
    this.removes++;
    ids.forEach((id) => this.objects.delete(id));
  }
}
