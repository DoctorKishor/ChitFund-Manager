import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Finance PWA & online-only sw.js configuration', () => {
  it('manifest.json uses neutral Finance branding with zero chit references', () => {
    const raw = fs.readFileSync(new URL('../../public/manifest.json', import.meta.url), 'utf8');
    const manifest = JSON.parse(raw);
    assert.equal(manifest.name, 'Finance');
    assert.equal(manifest.short_name, 'Finance');
    assert.doesNotMatch(raw, /chit|auction|treasury|passbook/i);
  });

  it('offline.html shows neutral Chrome-style unreachable page with zero chit references', () => {
    const html = fs.readFileSync(new URL('../../public/offline.html', import.meta.url), 'utf8');
    assert.doesNotMatch(html, /chit|treasury|auction|ledger|vault/i);
    assert.match(html, /ERR_INTERNET_DISCONNECTED|can.?t be reached|No internet/i);
  });

  it('sw.js never precaches "/" or "/passbook" and always bypasses "/__gate/"', () => {
    const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
    assert.match(sw, /__gate/);
    assert.doesNotMatch(sw, /'\/',/);
    assert.doesNotMatch(sw, /\/passbook/);
    assert.doesNotMatch(sw, /caches\.match\(['"]\/['"]\)/);
    assert.match(sw, /cache:\s*['"]no-store['"]/);
    assert.match(sw, /redirect:\s*request\.redirect/);
  });
});
