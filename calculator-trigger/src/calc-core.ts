export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface CalcSecretEnv {
  CODE_SALT?: string;
  LOCK_CODE_HASH?: string;
  UNLOCK_CODE_HASH?: string;
}

const CODE_PATTERN = /^\d{6,32}$/;
const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_MS = 15 * 60_000;

export async function sha256Salted(salt: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${code}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

async function setGateState(
  db: D1DatabaseLike,
  state: 'live' | 'locked',
  nowMs: number
): Promise<void> {
  const nowIso = new Date(nowMs).toISOString();
  await db
    .prepare('UPDATE gate_control SET state = ?, updated_at = ? WHERE id = 1')
    .bind(state, nowIso)
    .run();
  await db
    .prepare('UPDATE unlock_rate_limit SET failed_attempts = ?, locked_until = ? WHERE id = 1')
    .bind(0, null)
    .run();
}

export async function handleCalcEval(
  expr: string,
  env: CalcSecretEnv,
  db: D1DatabaseLike | undefined,
  nowMs: number = Date.now()
): Promise<{ result: string }> {
  const clean = expr.trim();
  if (!CODE_PATTERN.test(clean)) {
    return { result: expr };
  }

  if (!env.CODE_SALT || !db) {
    return { result: expr };
  }

  const candidateHash = await sha256Salted(env.CODE_SALT, clean);

  // Check emergency lock hash FIRST and unconditionally (never blocked by unlock cooldown).
  const expectedLockHash = env.LOCK_CODE_HASH?.trim().toLowerCase();
  if (expectedLockHash && constantTimeEqual(candidateHash, expectedLockHash)) {
    await setGateState(db, 'locked', nowMs);
    return { result: '0.00' };
  }

  const rateRow = await db
    .prepare('SELECT failed_attempts, locked_until FROM unlock_rate_limit WHERE id = 1')
    .first<{ failed_attempts?: unknown; locked_until?: unknown }>();

  const lockedUntilStr =
    typeof rateRow?.locked_until === 'string' ? rateRow.locked_until : null;
  const lockedUntilMs = lockedUntilStr ? Date.parse(lockedUntilStr) : NaN;

  if (Number.isFinite(lockedUntilMs) && lockedUntilMs > nowMs) {
    return { result: expr };
  }

  const expectedUnlockHash = env.UNLOCK_CODE_HASH?.trim().toLowerCase();
  if (expectedUnlockHash && constantTimeEqual(candidateHash, expectedUnlockHash)) {
    await setGateState(db, 'live', nowMs);
    return { result: '1.00' };
  }

  const priorAttempts = Number.isFinite(lockedUntilMs)
    ? 0
    : typeof rateRow?.failed_attempts === 'number' &&
        Number.isFinite(rateRow.failed_attempts)
      ? rateRow.failed_attempts
      : 0;

  const nextAttempts = priorAttempts + 1;
  const nextLockedUntil =
    nextAttempts >= MAX_FAILED_ATTEMPTS
      ? new Date(nowMs + COOLDOWN_MS).toISOString()
      : null;

  await db
    .prepare('UPDATE unlock_rate_limit SET failed_attempts = ?, locked_until = ? WHERE id = 1')
    .bind(nextAttempts, nextLockedUntil)
    .run();

  return { result: expr };
}
