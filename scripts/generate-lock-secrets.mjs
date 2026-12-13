#!/usr/bin/env node
/**
 * Generates CODE_SALT, LOCK_CODE_HASH, and UNLOCK_CODE_HASH for calculator-trigger
 * using the exact `${salt}:${code}` UTF-8 SHA-256 algorithm in
 * `calculator-trigger/src/calc-core.ts`.
 *
 * Security: Never writes secrets or hashes to disk and never echoes raw codes.
 */

import { createHash, randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const CODE_PATTERN = /^\d{6,32}$/;

function sha256Salted(salt, code) {
  return createHash('sha256').update(`${salt}:${code}`, 'utf8').digest('hex');
}

function printUsage() {
  console.log(`Usage:
  node scripts/generate-lock-secrets.mjs --lock <digits> --unlock <digits>
  node scripts/generate-lock-secrets.mjs            (interactive prompt)

Rules:
  - Both codes must be 6 to 32 digits (0-9 only), matching calc-core.ts.
  - Lock code and Unlock code must be different.
  - Nothing is written to disk.`);
}

function parseArgs(argv) {
  let lockCode = null;
  let unlockCode = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      return { help: true, lockCode: null, unlockCode: null };
    }
    if (arg === '--lock') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value after --lock');
      }
      lockCode = next.trim();
      i += 1;
    } else if (arg.startsWith('--lock=')) {
      lockCode = arg.slice('--lock='.length).trim();
    } else if (arg === '--unlock') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value after --unlock');
      }
      unlockCode = next.trim();
      i += 1;
    } else if (arg.startsWith('--unlock=')) {
      unlockCode = arg.slice('--unlock='.length).trim();
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { help: false, lockCode, unlockCode };
}

function assertValidCode(label, code) {
  if (!CODE_PATTERN.test(code)) {
    throw new Error(`${label} must be 6 to 32 digits (0-9 only).`);
  }
}

async function promptForMissingCodes(initialLock, initialUnlock) {
  if (initialLock !== null && initialUnlock !== null) {
    return { lockCode: initialLock, unlockCode: initialUnlock };
  }

  const rl = createInterface({ input, output });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (promptText) => {
    output.write(promptText);
    const next = await lines.next();
    if (next.done) {
      throw new Error('Input stream closed before all required codes were entered.');
    }
    return next.value.trim();
  };

  try {
    const lockCode =
      initialLock !== null
        ? initialLock
        : await ask('Enter Emergency LOCK code (6-32 digits): ');
    const unlockCode =
      initialUnlock !== null
        ? initialUnlock
        : await ask('Enter UNLOCK code (6-32 digits, different from lock): ');
    return { lockCode, unlockCode };
  } finally {
    rl.close();
  }
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help) {
    printUsage();
    return;
  }

  const { lockCode, unlockCode } = await promptForMissingCodes(
    parsed.lockCode,
    parsed.unlockCode
  );

  assertValidCode('Lock code', lockCode);
  assertValidCode('Unlock code', unlockCode);

  if (lockCode === unlockCode) {
    throw new Error('Lock code and Unlock code must be different.');
  }

  const codeSalt = randomBytes(32).toString('hex');
  const lockCodeHash = sha256Salted(codeSalt, lockCode);
  const unlockCodeHash = sha256Salted(codeSalt, unlockCode);

  console.log('');
  console.log('=== Generated Calculator Trigger Secrets (in-memory only; nothing saved to disk) ===');
  console.log(`CODE_SALT        = ${codeSalt}`);
  console.log(`LOCK_CODE_HASH   = ${lockCodeHash}`);
  console.log(`UNLOCK_CODE_HASH = ${unlockCodeHash}`);
  console.log('');
  console.log('Next: Upload these 3 secrets to the quickcalc-utility Worker.');
  console.log('Run these commands from inside the calculator-trigger folder, and paste each value when prompted:');
  console.log('');
  console.log('  cd calculator-trigger');
  console.log('  npx wrangler secret put CODE_SALT');
  console.log('  npx wrangler secret put LOCK_CODE_HASH');
  console.log('  npx wrangler secret put UNLOCK_CODE_HASH');
  console.log('');
  console.log('Tip: Save your raw numeric Lock/Unlock PINs in a password manager (never in Git or project files).');
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
