import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { createDraftId } from '../src/lib/draftIds.ts';

test('surface drafts can be created without secure-context crypto APIs', () => {
  const crypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {} });
  try {
    assert.equal(typeof globalThis.crypto.randomUUID, 'undefined');
    assert.ok(createDraftId('surface').startsWith('surface-'));
  } finally {
    if (crypto) Object.defineProperty(globalThis, 'crypto', crypto);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
});

test('draft keys remain unique when many areas and surfaces are added in the same millisecond', () => {
  const clock = mock.method(Date, 'now', () => 1796565600000);
  try {
    const ids = Array.from({ length: 10000 }, (_, index) => createDraftId(index % 2 ? 'surface' : 'area'));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((id) => /^(area|surface)-[a-z0-9]+-[a-z0-9]+$/.test(id)));
  } finally {
    clock.mock.restore();
  }
});
