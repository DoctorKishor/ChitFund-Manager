/**
 * Dues Reminder Tracking Helpers
 *
 * Pure utilities to key, parse, merge, and human-format WhatsApp reminder send
 * timestamps & counts per ticket and chit cycle month.
 */

export interface ReminderTrackEntry {
  count: number;
  lastSentAt: string;
}

export type ReminderHistoryMap = Record<string, ReminderTrackEntry>;

export const REMINDER_AUDIT_PREFIX = 'DUES_REMINDER_SENT';
export const REMINDER_AUDIT_TABLE = 'dues_reminders';

/**
 * Generates a unique key scoping reminders to a specific chit group, cycle month, and ticket.
 */
export function getReminderTrackingKey(
  groupId: string,
  monthNum: number | string,
  memberId: string
): string {
  return `${groupId}::${Number(monthNum)}::${memberId}`;
}

/**
 * Builds a structured audit log description string stored in `security_audit_logs`.
 * Format: DUES_REMINDER_SENT|<groupId>|<monthNum>|<memberId>|<human summary>
 */
export function buildReminderAuditDescription(params: {
  groupId: string;
  groupName: string;
  monthNum: number | string;
  memberId: string;
  memberName: string;
  ticketNumber: number | string;
  dueAmount: number;
}): string {
  const safeAmt = Math.round(Number(params.dueAmount || 0)).toLocaleString('en-IN');
  return `${REMINDER_AUDIT_PREFIX}|${params.groupId}|${Number(params.monthNum)}|${params.memberId}|Sent dues reminder to ${params.memberName} (#${params.ticketNumber}) for ${params.groupName} Month ${params.monthNum} (₹${safeAmt})`;
}

/**
 * Parses `security_audit_logs` rows with `DUES_REMINDER_SENT|...` descriptions into a map
 * containing the send count and most recent ISO timestamp per ticket/cycle key.
 */
export function parseReminderAuditRows(
  rows: Array<{ action_description?: string | null; timestamp?: string | null }>
): ReminderHistoryMap {
  const map: ReminderHistoryMap = {};
  if (!Array.isArray(rows)) return map;

  for (const row of rows) {
    const desc = row?.action_description || '';
    if (!desc.startsWith(`${REMINDER_AUDIT_PREFIX}|`)) continue;

    const parts = desc.split('|');
    if (parts.length < 4) continue;

    const groupId = parts[1]?.trim();
    const monthNum = parts[2]?.trim();
    const memberId = parts[3]?.trim();
    if (!groupId || monthNum === undefined || !memberId) continue;

    const ts = row?.timestamp ? new Date(row.timestamp).toISOString() : new Date().toISOString();
    const key = getReminderTrackingKey(groupId, monthNum, memberId);
    const existing = map[key];
    if (!existing) {
      map[key] = { count: 1, lastSentAt: ts };
    } else {
      const existingMs = new Date(existing.lastSentAt).getTime();
      const currentMs = new Date(ts).getTime();
      map[key] = {
        count: existing.count + 1,
        lastSentAt: currentMs > existingMs ? ts : existing.lastSentAt,
      };
    }
  }

  return map;
}

/**
 * Increments a single reminder entry cleanly inside a history map.
 */
export function incrementReminderEntry(
  prevMap: ReminderHistoryMap,
  key: string,
  sentAtIso: string = new Date().toISOString()
): ReminderHistoryMap {
  const existing = prevMap[key];
  const existingMs = existing ? new Date(existing.lastSentAt).getTime() : 0;
  const incomingMs = new Date(sentAtIso).getTime();
  return {
    ...prevMap,
    [key]: {
      count: (existing?.count || 0) + 1,
      lastSentAt: incomingMs >= existingMs ? sentAtIso : existing.lastSentAt,
    },
  };
}

/**
 * Merges local and Supabase-backed reminder maps, keeping the higher send count
 * and newest timestamp so cross-device and instant optimistic sends stay aligned.
 */
export function mergeReminderHistory(
  localMap: ReminderHistoryMap,
  remoteMap: ReminderHistoryMap
): ReminderHistoryMap {
  const merged: ReminderHistoryMap = { ...localMap };
  for (const [key, remote] of Object.entries(remoteMap)) {
    const local = merged[key];
    if (!local) {
      merged[key] = remote;
      continue;
    }
    const localMs = new Date(local.lastSentAt).getTime();
    const remoteMs = new Date(remote.lastSentAt).getTime();
    merged[key] = {
      count: Math.max(local.count, remote.count),
      lastSentAt: remoteMs > localMs ? remote.lastSentAt : local.lastSentAt,
    };
  }
  return merged;
}

/**
 * Returns a senior-friendly compact elapsed label such as "Just now", "5m ago",
 * "3h ago", "2d ago", or a short date for older reminders.
 */
export function formatReminderElapsed(
  lastSentIso: string,
  nowMs: number = Date.now()
): string {
  const sentMs = new Date(lastSentIso).getTime();
  if (isNaN(sentMs)) return 'Sent';

  const diffSec = Math.max(0, Math.floor((nowMs - sentMs) / 1000));
  if (diffSec < 60) return 'Just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return new Date(sentMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
