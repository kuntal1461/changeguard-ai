import { describe, expect, it } from 'vitest';
import { connectionChangeOf } from './graph-connector';

describe('connectionChangeOf', () => {
  it('reads the documented request shape', () => {
    expect(connectionChangeOf({ action: 'CREATED', name: 'x', connectionId: 'c-1' })).toEqual({
      action: 'CREATED',
      connectionId: 'c-1',
    });
  });
  it('reads the example shape wrapped in body', () => {
    expect(connectionChangeOf({ body: { action: 'DELETED', connectionId: 'c-1' } })).toEqual({
      action: 'DELETED',
      connectionId: 'c-1',
    });
  });
  it('drops anything malformed', () => {
    expect(connectionChangeOf(undefined)).toEqual({});
    expect(connectionChangeOf({ action: 3, connectionId: '' })).toEqual({});
  });
});
