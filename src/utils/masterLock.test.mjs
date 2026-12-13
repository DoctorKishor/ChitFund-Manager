import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchGateStatus, wipeLocalAppData } from './masterLock.ts';

describe('masterLock client helpers', () => {
  it('returns live only on HTTP 200 with { state: "live" }', async () => {
    const res = await fetchGateStatus(async () => new Response(JSON.stringify({ state: 'live' }), { status: 200 }));
    assert.equal(res, 'live');
  });

  it('returns locked on { state: "locked" } or HTTP 404/403', async () => {
    assert.equal(
      await fetchGateStatus(async () => new Response(JSON.stringify({ state: 'locked' }), { status: 200 })),
      'locked'
    );
    assert.equal(
      await fetchGateStatus(async () => new Response('Not Found', { status: 404 })),
      'locked'
    );
    assert.equal(
      await fetchGateStatus(async () => new Response('Forbidden', { status: 403 })),
      'locked'
    );
  });

  it('fails closed to offline on network failure, 500, or invalid JSON', async () => {
    assert.equal(await fetchGateStatus(async () => { throw new Error('offline'); }), 'offline');
    assert.equal(await fetchGateStatus(async () => new Response('err', { status: 500 })), 'offline');
    assert.equal(await fetchGateStatus(async () => new Response('not-json', { status: 200 })), 'offline');
    assert.equal(
      await fetchGateStatus(
        (_input, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
        10
      ),
      'offline'
    );
  });

  it('wipeLocalAppData clears storage, caches, SW registrations, and signs out even if one step throws', async () => {
    const cleared = { local: false, session: false, deletedCaches: [], unregistered: 0, signedOut: false, deletedDbs: [] };
    await wipeLocalAppData({
      localStorage: { clear() { cleared.local = true; } },
      sessionStorage: { clear() { throw new Error('blocked'); } },
      caches: {
        async keys() { return ['c1', 'c2']; },
        async delete(k) { cleared.deletedCaches.push(k); return true; },
      },
      serviceWorker: {
        async getRegistrations() { return [{ async unregister() { cleared.unregistered++; return true; } }]; },
      },
      indexedDB: {
        async databases() { return [{ name: 'db1' }]; },
        deleteDatabase(name) { cleared.deletedDbs.push(name); },
      },
      signOutLocal: async () => { cleared.signedOut = true; },
    });
    assert.equal(cleared.local, true);
    assert.deepEqual(cleared.deletedCaches, ['c1', 'c2']);
    assert.equal(cleared.unregistered, 1);
    assert.deepEqual(cleared.deletedDbs, ['db1']);
    assert.equal(cleared.signedOut, true);
  });
});
