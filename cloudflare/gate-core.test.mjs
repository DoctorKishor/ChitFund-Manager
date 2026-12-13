import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleGateRequest, readGateState, buildNotFoundResponse } from './gate-core.ts';

function createMockDb(row, shouldThrow = false) {
  return {
    prepare() {
      return {
        async first() {
          if (shouldThrow) throw new Error('D1 unavailable');
          return row;
        },
        bind() { return this; },
        async run() { return { success: true }; },
      };
    },
  };
}

describe('gate-core', () => {
  it('returns live from /__gate/status with no-store header when gate_control is live', async () => {
    const db = createMockDb({ state: 'live' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/__gate/status'),
      db,
      async () => new Response('should-not-forward')
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.deepEqual(await res.json(), { state: 'live' });
  });

  it('returns 404 Not Found with zero chit text and no-store when state is locked', async () => {
    const db = createMockDb({ state: 'locked' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/', {
        headers: { accept: 'text/html' },
      }),
      db,
      async () => new Response('<h1>Chit Funds</h1>', { status: 200 })
    );
    assert.equal(res.status, 404);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    const body = await res.text();
    assert.match(body, /404/);
    assert.doesNotMatch(body, /chit|finance|admin|maintenance/i);
  });

  it('still returns 200 JSON { state: "locked" } on /__gate/status so open PWAs self-wipe', async () => {
    const db = createMockDb({ state: 'locked' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/__gate/status'),
      db,
      async () => new Response('unused')
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.deepEqual(await res.json(), { state: 'locked' });
  });

  it('forwards live HTML requests and forces Cache-Control: no-store on text/html', async () => {
    const db = createMockDb({ state: 'live' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/'),
      db,
      async () => new Response('<html>live</html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
      })
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.equal(await res.text(), '<html>live</html>');
  });

  it('defaults to live if gate_control row is missing, and fails closed to locked if DB binding is undefined', async () => {
    assert.equal(await readGateState(createMockDb(null)), 'live');
    assert.equal(await readGateState(undefined), 'locked');
    assert.equal(await readGateState(createMockDb(null, true)), 'locked');
  });

  it('returns plain-text 404 with no-store for non-HTML locked requests and preserves headers on live non-HTML assets', async () => {
    const lockedRes = buildNotFoundResponse(false);
    assert.equal(lockedRes.status, 404);
    assert.match(lockedRes.headers.get('content-type') || '', /text\/plain/);
    assert.match(lockedRes.headers.get('cache-control') || '', /no-store/);
    assert.match(await lockedRes.text(), /404/);

    const db = createMockDb({ state: 'live' });
    const assetRes = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/app.js'),
      db,
      async () => new Response('console.log(1)', {
        status: 200,
        headers: { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=31536000' },
      })
    );
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000');
  });
});
