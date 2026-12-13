import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sha256Salted, constantTimeEqual, handleCalcEval } from './calc-core.ts';

function createStatefulMockDb(initialState = 'live') {
  const store = {
    state: initialState,
    failedAttempts: 0,
    lockedUntil: null,
    queries: [],
  };
  return {
    store,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          store.queries.push(sql);
          if (sql.includes('unlock_rate_limit')) {
            return { failed_attempts: store.failedAttempts, locked_until: store.lockedUntil };
          }
          return { state: store.state };
        },
        async run() {
          store.queries.push(sql);
          if (sql.includes('UPDATE gate_control')) {
            store.state = params[0];
          } else if (sql.includes('UPDATE unlock_rate_limit')) {
            store.failedAttempts = params[0];
            store.lockedUntil = params[1];
          }
          return { success: true };
        },
      };
    },
  };
}

describe('calc-core', async () => {
  const salt = 'test-salt-99';
  const lockCode = '749210';
  const unlockCode = '951753852';
  const env = {
    CODE_SALT: salt,
    LOCK_CODE_HASH: await sha256Salted(salt, lockCode),
    UNLOCK_CODE_HASH: await sha256Salted(salt, unlockCode),
  };

  it('locks gate_control and returns "0.00" when LOCK_CODE_HASH matches', async () => {
    const db = createStatefulMockDb('live');
    const out = await handleCalcEval(lockCode, env, db, 1000);
    assert.deepEqual(out, { result: '0.00' });
    assert.equal(db.store.state, 'locked');
  });

  it('unlocks gate_control and returns "1.00" when UNLOCK_CODE_HASH matches', async () => {
    const db = createStatefulMockDb('locked');
    const out = await handleCalcEval(unlockCode, env, db, 1000);
    assert.deepEqual(out, { result: '1.00' });
    assert.equal(db.store.state, 'live');
  });

  it('echoes unmatched digits unchanged and triggers 15-min unlock cooldown after 5 failures', async () => {
    const db = createStatefulMockDb('locked');
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) {
      const res = await handleCalcEval('111111', env, db, t0 + i * 1000);
      assert.deepEqual(res, { result: '111111' });
    }
    assert.equal(db.store.failedAttempts, 5);
    assert.ok(db.store.lockedUntil !== null);

    // During 15-min cooldown, even valid unlockCode is ignored and echoed
    const blockedUnlock = await handleCalcEval(unlockCode, env, db, t0 + 60_000);
    assert.deepEqual(blockedUnlock, { result: unlockCode });
    assert.equal(db.store.state, 'locked');

    // After 15 minutes + 1s, unlockCode works again
    const allowedUnlock = await handleCalcEval(unlockCode, env, db, t0 + 15 * 60_000 + 5_000);
    assert.deepEqual(allowedUnlock, { result: '1.00' });
    assert.equal(db.store.state, 'live');
    assert.equal(db.store.failedAttempts, 0);
    assert.equal(db.store.lockedUntil, null);
  });

  it('NEVER blocks emergency Lock code even when unlock cooldown is active', async () => {
    const db = createStatefulMockDb('live');
    db.store.failedAttempts = 5;
    db.store.lockedUntil = new Date(2_000_000).toISOString();
    const out = await handleCalcEval(lockCode, env, db, 1_500_000);
    assert.deepEqual(out, { result: '0.00' });
    assert.equal(db.store.state, 'locked');
    assert.equal(db.store.failedAttempts, 0);
    assert.equal(db.store.lockedUntil, null);
  });

  it('returns expr unchanged without touching DB for non-code expressions', async () => {
    const db = createStatefulMockDb('locked');
    assert.deepEqual(await handleCalcEval('12+34', env, db, 1000), { result: '12+34' });
    assert.deepEqual(await handleCalcEval('12345', env, db, 1000), { result: '12345' });
    assert.deepEqual(await handleCalcEval('1'.repeat(33), env, db, 1000), { result: '1'.repeat(33) });
    assert.equal(db.store.queries.length, 0);
  });

  it('returns expr unchanged when CODE_SALT or db is missing', async () => {
    const db = createStatefulMockDb('locked');
    assert.deepEqual(await handleCalcEval(unlockCode, { ...env, CODE_SALT: undefined }, db, 1000), {
      result: unlockCode,
    });
    assert.deepEqual(await handleCalcEval(unlockCode, env, undefined, 1000), {
      result: unlockCode,
    });
    assert.equal(db.store.queries.length, 0);
  });

  it('resets stale failedAttempts after expired cooldown before recording a new failure', async () => {
    const db = createStatefulMockDb('locked');
    db.store.failedAttempts = 5;
    db.store.lockedUntil = new Date(1_000_000).toISOString();
    const out = await handleCalcEval('222222', env, db, 1_000_001);
    assert.deepEqual(out, { result: '222222' });
    assert.equal(db.store.failedAttempts, 1);
    assert.equal(db.store.lockedUntil, null);
  });

  it('compares strings in constant time with length check', () => {
    assert.equal(constantTimeEqual('abcd', 'abcd'), true);
    assert.equal(constantTimeEqual('abcd', 'abce'), false);
    assert.equal(constantTimeEqual('abcd', 'abc'), false);
  });
});
