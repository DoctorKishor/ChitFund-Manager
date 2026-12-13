import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderAuditDescription,
  formatReminderElapsed,
  getReminderTrackingKey,
  incrementReminderEntry,
  mergeReminderHistory,
  parseReminderAuditRows,
} from './reminderTracking.ts';

describe('reminderTracking', () => {
  it('builds, parses, and aggregates audit log reminder events per ticket & cycle month', () => {
    const desc1 = buildReminderAuditDescription({
      groupId: 'grp-c',
      groupName: 'Group C',
      monthNum: 2,
      memberId: 'mem-1',
      memberName: 'Kishor',
      ticketNumber: 1,
      dueAmount: 5000,
    });
    const desc2 = buildReminderAuditDescription({
      groupId: 'grp-c',
      groupName: 'Group C',
      monthNum: 2,
      memberId: 'mem-1',
      memberName: 'Kishor',
      ticketNumber: 1,
      dueAmount: 5000,
    });
    const descOtherMonth = buildReminderAuditDescription({
      groupId: 'grp-c',
      groupName: 'Group C',
      monthNum: 1,
      memberId: 'mem-1',
      memberName: 'Kishor',
      ticketNumber: 1,
      dueAmount: 5000,
    });

    const parsed = parseReminderAuditRows([
      { action_description: desc1, timestamp: '2026-12-13T10:00:00Z' },
      { action_description: desc2, timestamp: '2026-12-13T12:30:00Z' },
      { action_description: descOtherMonth, timestamp: '2026-11-15T10:00:00Z' },
      { action_description: 'UNRELATED_AUDIT_EVENT', timestamp: '2026-12-13T11:00:00Z' },
    ]);

    const m2Key = getReminderTrackingKey('grp-c', 2, 'mem-1');
    const m1Key = getReminderTrackingKey('grp-c', 1, 'mem-1');
    assert.equal(parsed[m2Key].count, 2);
    assert.equal(parsed[m2Key].lastSentAt, '2026-12-13T12:30:00.000Z');
    assert.equal(parsed[m1Key].count, 1);
  });

  it('merges local optimistic sends with remote audit rows without losing clicks', () => {
    const k = getReminderTrackingKey('grp-c', 2, 'mem-7');
    let local = {};
    local = incrementReminderEntry(local, k, '2026-12-13T13:05:00.000Z');
    local = incrementReminderEntry(local, k, '2026-12-13T13:10:00.000Z');

    const remote = {
      [k]: { count: 1, lastSentAt: '2026-12-13T13:05:00.000Z' },
    };
    const merged = mergeReminderHistory(local, remote);
    assert.equal(merged[k].count, 2);
    assert.equal(merged[k].lastSentAt, '2026-12-13T13:10:00.000Z');
  });

  it('formats elapsed reminder duration in plain short terms', () => {
    const now = new Date('2026-12-13T13:00:00.000Z').getTime();
    assert.equal(formatReminderElapsed('2026-12-13T12:59:35.000Z', now), 'Just now');
    assert.equal(formatReminderElapsed('2026-12-13T12:45:00.000Z', now), '15m ago');
    assert.equal(formatReminderElapsed('2026-12-13T09:00:00.000Z', now), '4h ago');
    assert.equal(formatReminderElapsed('2026-12-11T10:00:00.000Z', now), '2d ago');
  });
});
