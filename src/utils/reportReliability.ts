/**
 * Shared Payment Allocation, Reliability Scoring, Post-Win Discipline & Laaba Seetu Forecast
 *
 * Single source of truth used by ReportsCenter and AuctionAnalytics so that
 * collection totals, delays, trust scores, and master member health never diverge.
 */

export type ReliabilityStatus = 'Reliable' | 'Watch' | 'At risk';

export type PostWinDisciplineStatus =
  | 'Not Won Yet'
  | 'Too Early'
  | 'Disciplined Winner'
  | 'Slight Delay After Win'
  | 'Post-Win Default Risk';

export interface PostWinDisciplineInfo {
  status: PostWinDisciplineStatus;
  wonMonth: number | null;
  preWinOnTimePct: number | null;
  postWinOnTimePct: number | null;
  postWinUnpaidCount: number;
  postWinAvgDelayDays: number;
  summary: string;
}

export interface MemberReliabilityResult {
  id: string;
  profileId: string | null;
  name: string;
  ticket: number;
  phone: string;
  monthlyInstallment: number;
  score: number;
  onTimeCount: number;
  unpaidCount: number;
  evaluatedMonthsCount: number;
  avgLateDays: number;
  status: ReliabilityStatus;
  totalExpectedToDate: number;
  totalPaid: number;
  cumulativeDue: number;
  monthsOverdue: number;
  delayDays: number;
  delayLabel: string;
  postWinDiscipline: PostWinDisciplineInfo;
}

export interface LaabaSeetuForecast {
  totalValue: number;
  currentPool: number;
  progressPct: number;
  remainingAmountNeeded: number;
  avgDiscountPerRound: number;
  estimatedRoundsNeeded: number;
  isReadyNow: boolean;
  summary: string;
}

export function isCompletedTransaction(t: any): boolean {
  if (!t) return false;
  return !t.status || t.status === 'completed';
}

function getFirstSundayOnOrAfterDay(year: number, month: number, cutoffDay: number = 10): Date {
  const safeCutoff = Math.max(1, Math.min(cutoffDay, 31));
  const d = new Date(year, month, safeCutoff);
  while (d.getDay() !== 0) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}

export function getCanonicalCycleDueDate(group: any, cycleMonth: number): Date {
  const cutoffDay = Number(group?.auction_day_of_month ?? group?.auctionDayOfMonth ?? 10);
  const rawTime = group?.auction_time || group?.next_auction_time || '19:00';
  const [hStr, mStr] = String(rawTime).split(':');
  const targetHour = parseInt(hStr || '19', 10);
  const targetMinute = parseInt(mStr || '0', 10);

  if (group?.next_auction_date && Number(group?.current_month) === cycleMonth) {
    const parts = String(group.next_auction_date).split('-');
    if (parts.length === 3) {
      const explicit = new Date(
        parseInt(parts[0], 10),
        parseInt(parts[1], 10) - 1,
        parseInt(parts[2], 10),
        targetHour,
        targetMinute,
        0,
        0
      );
      if (!isNaN(explicit.getTime())) return explicit;
    }
  }

  const startRaw = group?.start_date || group?.startDate;
  if (startRaw) {
    let startYear: number | undefined;
    let startMonth: number | undefined;
    if (typeof startRaw === 'string' && startRaw.includes('-')) {
      const parts = startRaw.split('-');
      if (parts[0] && parts[1]) {
        startYear = parseInt(parts[0], 10);
        startMonth = parseInt(parts[1], 10) - 1;
      }
    }
    if (startYear === undefined || isNaN(startYear) || startMonth === undefined || isNaN(startMonth)) {
      const parsed = new Date(startRaw);
      if (!isNaN(parsed.getTime())) {
        startYear = parsed.getFullYear();
        startMonth = parsed.getMonth();
      }
    }
    if (startYear !== undefined && !isNaN(startYear) && startMonth !== undefined && !isNaN(startMonth)) {
      if (cycleMonth === 0) {
        return new Date(startYear, startMonth, cutoffDay, targetHour, targetMinute, 0, 0);
      }
      const targetMonthDate = new Date(startYear, startMonth + cycleMonth, 1);
      const sunday = getFirstSundayOnOrAfterDay(targetMonthDate.getFullYear(), targetMonthDate.getMonth(), cutoffDay);
      return new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), targetHour, targetMinute, 0, 0);
    }
  }

  const now = new Date();
  const sunday = getFirstSundayOnOrAfterDay(now.getFullYear(), now.getMonth(), cutoffDay);
  return new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), targetHour, targetMinute, 0, 0);
}

/**
 * Allocates completed collection transactions in a group to individual tickets without
 * double-counting multi-ticket subscribers who paid in an untagged lump sum.
 */
export function allocateGroupCollectionsToTickets(params: {
  members: any[];
  transactions: any[];
  baseInstallment: number;
  groupId?: string;
}): Map<string, any[]> {
  const { members, transactions, baseInstallment, groupId } = params;
  const result = new Map<string, any[]>();
  members.forEach((m) => {
    if (m?.id) result.set(m.id, []);
  });

  const collections = (transactions || []).filter(
    (t) =>
      t &&
      t.type === 'collection' &&
      isCompletedTransaction(t) &&
      (!groupId || t.group_id === groupId) &&
      Number(t.amount || 0) > 0
  );

  const untaggedByProfile = new Map<string, any[]>();

  collections.forEach((tx) => {
    if (tx.group_member_id && result.has(tx.group_member_id)) {
      result.get(tx.group_member_id)!.push(tx);
      return;
    }

    if (tx.notes) {
      const ticketMatch = String(tx.notes).match(/\bTicket\s*#(\d+)\b/i);
      if (ticketMatch) {
        const ticketNum = parseInt(ticketMatch[1], 10);
        const target = members.find(
          (m) => Number(m.ticket_number) === ticketNum && (!tx.profile_id || !m.profile_id || m.profile_id === tx.profile_id)
        );
        if (target && result.has(target.id)) {
          result.get(target.id)!.push(tx);
          return;
        }
      }
    }

    if (tx.profile_id) {
      const list = untaggedByProfile.get(tx.profile_id) || [];
      list.push(tx);
      untaggedByProfile.set(tx.profile_id, list);
    }
  });

  untaggedByProfile.forEach((profileTxs, profileId) => {
    const subscriberTickets = members
      .filter((m) => m.profile_id === profileId)
      .sort((a, b) => Number(a.ticket_number || 0) - Number(b.ticket_number || 0));
    if (subscriberTickets.length === 0) return;

    if (subscriberTickets.length === 1) {
      const onlyTicket = subscriberTickets[0];
      const arr = result.get(onlyTicket.id) || [];
      arr.push(...profileTxs);
      result.set(onlyTicket.id, arr);
      return;
    }

    // Multiple tickets for this profile_id: split untagged amounts fairly by ticket installment
    const sortedTxs = [...profileTxs].sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return ta - tb;
    });

    sortedTxs.forEach((tx) => {
      let remaining = Number(tx.amount || 0);
      const cycleKey = tx.cycle_month !== null && tx.cycle_month !== undefined ? Number(tx.cycle_month) : null;

      for (const ticket of subscriberTickets) {
        if (remaining <= 0) break;
        const ticketInst = Number(ticket.custom_installment ?? baseInstallment) || baseInstallment;
        const existingArr = result.get(ticket.id) || [];
        const alreadyInCycle =
          cycleKey !== null
            ? existingArr
                .filter((et) => Number(et.cycle_month) === cycleKey)
                .reduce((s, et) => s + Number(et.amount || 0), 0)
            : 0;
        const needed = ticketInst > 0 ? Math.max(0, ticketInst - alreadyInCycle) : remaining;
        if (needed <= 0) continue;

        const slice = Math.min(remaining, needed);
        existingArr.push({ ...tx, amount: slice });
        result.set(ticket.id, existingArr);
        remaining -= slice;
      }

      if (remaining > 0) {
        const firstArr = result.get(subscriberTickets[0].id) || [];
        firstArr.push({ ...tx, amount: remaining });
        result.set(subscriberTickets[0].id, firstArr);
      }
    });
  });

  return result;
}

export function extractTxCycleMonth(tx: any): number | null {
  if (tx?.cycle_month !== null && tx?.cycle_month !== undefined) {
    const n = Number(tx.cycle_month);
    return isNaN(n) ? null : n;
  }
  if (tx?.notes) {
    const mMatch = String(tx.notes).match(/\bMonth\s*[:#-]?\s*(\d+)\b|\bM(\d+)\b/i);
    if (mMatch) {
      const num = parseInt(mMatch[1] || mMatch[2], 10);
      if (!isNaN(num)) return num;
    }
  }
  return null;
}

export function computeGroupReliabilityMetrics(params: {
  group: any;
  members: any[];
  transactions: any[];
  auctionLogs: any[];
  now?: Date;
}): MemberReliabilityResult[] {
  const { group, members, transactions, auctionLogs, now = new Date() } = params;
  if (!group || !members || members.length === 0) return [];

  const totalVal = Number(group.total_value ?? group.totalValue ?? 0);
  const duration = Number(group.duration_months ?? group.duration ?? group.member_count ?? 1) || 1;
  const baseInst = duration > 0 ? Math.round(totalVal / duration) : 0;
  const currentM = Math.max(0, Number(group.current_month ?? group.currentMonth ?? 0));
  const poolVal = Number(group.kai_iruppu_pool ?? group.kaiIruppuPool ?? 0);

  const groupAuctions = (auctionLogs || []).filter((a) => a.group_id === group.id);
  const allocatedByMember = allocateGroupCollectionsToTickets({
    members,
    transactions,
    baseInstallment: baseInst,
    groupId: group.id,
  });

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  return members.map((member) => {
    const prof = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
    const memberName = member.alias_name || prof?.full_name || `Ticket #${member.ticket_number || '?'}`;
    const ticketNumber = Number(member.ticket_number || 1);
    const phoneNumber = prof?.phone_number || '';
    const monthlyInstallment =
      member.custom_installment !== null && member.custom_installment !== undefined
        ? Number(member.custom_installment)
        : baseInst;

    const memberTxs = allocatedByMember.get(member.id) || [];

    // Separate explicitly cycle-tagged payments vs untagged payments (so M2 payments don't leak into M1)
    const taggedByMonth = new Map<number, any[]>();
    const untaggedTxs: any[] = [];
    memberTxs.forEach((tx) => {
      const cm = extractTxCycleMonth(tx);
      if (cm !== null) {
        const list = taggedByMonth.get(cm) || [];
        list.push(tx);
        taggedByMonth.set(cm, list);
      } else {
        untaggedTxs.push(tx);
      }
    });

    // Determine winning round if any
    const winAuction = groupAuctions.find(
      (a) =>
        Number(a.month || 0) >= 1 &&
        ((a.winning_member_id && a.winning_member_id === member.id) ||
          (!a.winning_member_id && member.profile_id && a.winning_bidder_id === member.profile_id))
    );
    const wonMonth = winAuction ? Number(winAuction.month) : member.has_won_regular ? 1 : null;

    let untaggedPoolRemaining = untaggedTxs.reduce((s, t) => s + Number(t.amount || 0), 0);
    const latestUntaggedDate = untaggedTxs[0]?.created_at ? new Date(untaggedTxs[0].created_at) : null;

    let onTimeCount = 0;
    let unpaidPastDueCount = 0;
    let lateMonthsCount = 0;
    let totalLateDaysSum = 0;
    let totalExpectedToDate = 0;
    let totalPaidAllocated = 0;
    let monthsOverdue = 0;
    let maxOverdueDays = 0;

    let preWinEvaluated = 0;
    let preWinOnTime = 0;
    let postWinEvaluated = 0;
    let postWinOnTime = 0;
    let postWinUnpaid = 0;
    let postWinLateDaysSum = 0;
    let postWinLateCount = 0;

    const evaluatedMonthsCount = currentM + 1; // M0 .. currentM

    for (let m = 0; m <= currentM; m++) {
      const mAuction = groupAuctions.find((a) => Number(a.month) === m);
      const isLaaba =
        m > 0 &&
        (mAuction
          ? Boolean(mAuction.is_laaba_seetu)
          : m === currentM && totalVal > 0 && poolVal >= totalVal);
      const monthDue = isLaaba ? 0 : monthlyInstallment;
      totalExpectedToDate += monthDue;

      const cycleDate = m > 0 && mAuction?.created_at
        ? new Date(mAuction.created_at)
        : getCanonicalCycleDueDate(group, m);
      const cycleMidnight = new Date(cycleDate.getFullYear(), cycleDate.getMonth(), cycleDate.getDate()).getTime();
      const isDueDatePassed = todayMidnight > cycleMidnight;

      const explicitTxs = taggedByMonth.get(m) || [];
      let monthPaid = explicitTxs.reduce((s, t) => s + Number(t.amount || 0), 0);

      if (monthDue > 0 && monthPaid < monthDue && untaggedPoolRemaining > 0) {
        const needed = monthDue - monthPaid;
        const taken = Math.min(untaggedPoolRemaining, needed);
        monthPaid += taken;
        untaggedPoolRemaining -= taken;
      }

      totalPaidAllocated += monthPaid;

      const isPaidFull = monthPaid >= monthDue;
      let monthOnTime = false;
      let monthDiffDays = 0;

      if (monthDue === 0) {
        monthOnTime = true;
      } else if (isPaidFull) {
        const pDateRaw = explicitTxs[0]?.created_at
          ? new Date(explicitTxs[0].created_at)
          : latestUntaggedDate || cycleDate;
        const pMidnight = new Date(pDateRaw.getFullYear(), pDateRaw.getMonth(), pDateRaw.getDate()).getTime();
        monthDiffDays = Math.round((pMidnight - cycleMidnight) / (1000 * 60 * 60 * 24));
        if (monthDiffDays <= 0) {
          monthOnTime = true;
        } else {
          lateMonthsCount += 1;
          totalLateDaysSum += monthDiffDays;
        }
      } else if (isDueDatePassed) {
        monthDiffDays = Math.round((todayMidnight - cycleMidnight) / (1000 * 60 * 60 * 24));
        unpaidPastDueCount += 1;
        monthsOverdue += 1;
        lateMonthsCount += 1;
        totalLateDaysSum += monthDiffDays;
        if (monthDiffDays > maxOverdueDays) maxOverdueDays = monthDiffDays;
      } else {
        // Current month not yet past due date — count neither as late nor unpaid defaulter yet
        monthOnTime = true;
      }

      if (monthOnTime) onTimeCount += 1;

      if (wonMonth !== null) {
        if (m <= wonMonth) {
          preWinEvaluated += 1;
          if (monthOnTime) preWinOnTime += 1;
        } else {
          postWinEvaluated += 1;
          if (monthOnTime) {
            postWinOnTime += 1;
          } else {
            postWinLateCount += 1;
            postWinLateDaysSum += Math.max(0, monthDiffDays);
            if (!isPaidFull && isDueDatePassed) postWinUnpaid += 1;
          }
        }
      }
    }

    const totalMemberPaidReal = memberTxs.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalPaid = Math.max(totalPaidAllocated, totalMemberPaidReal);
    const cumulativeDue = Math.max(0, totalExpectedToDate - totalPaid);

    const avgLateDays = lateMonthsCount > 0 ? Math.round((totalLateDaysSum / lateMonthsCount) * 10) / 10 : 0;

    let score = Math.round((onTimeCount / Math.max(1, evaluatedMonthsCount)) * 100);
    if (unpaidPastDueCount > 0) {
      score = Math.max(0, score - unpaidPastDueCount * 30);
    }
    if (avgLateDays > 10) {
      score = Math.max(0, score - Math.min(30, Math.round((avgLateDays - 10) * 1.5)));
    }
    score = Math.max(0, Math.min(100, score));

    let status: ReliabilityStatus = 'Reliable';
    if (unpaidPastDueCount >= 2 || score < 40 || avgLateDays >= 15) {
      status = 'At risk';
    } else if (unpaidPastDueCount === 1 || score < 80 || avgLateDays >= 5) {
      status = 'Watch';
    }

    // Post-Win Discipline classification
    let postWinDiscipline: PostWinDisciplineInfo;
    if (wonMonth === null) {
      postWinDiscipline = {
        status: 'Not Won Yet',
        wonMonth: null,
        preWinOnTimePct: null,
        postWinOnTimePct: null,
        postWinUnpaidCount: 0,
        postWinAvgDelayDays: 0,
        summary: 'Has not taken a prize pot yet',
      };
    } else if (postWinEvaluated === 0) {
      const prePct = preWinEvaluated > 0 ? Math.round((preWinOnTime / preWinEvaluated) * 100) : 100;
      postWinDiscipline = {
        status: 'Too Early',
        wonMonth,
        preWinOnTimePct: prePct,
        postWinOnTimePct: null,
        postWinUnpaidCount: 0,
        postWinAvgDelayDays: 0,
        summary: `Won in Month ${wonMonth}; post-win payment check starts next cycle`,
      };
    } else {
      const prePct = preWinEvaluated > 0 ? Math.round((preWinOnTime / preWinEvaluated) * 100) : 100;
      const postPct = Math.round((postWinOnTime / postWinEvaluated) * 100);
      const postAvgDelay = postWinLateCount > 0 ? Math.round((postWinLateDaysSum / postWinLateCount) * 10) / 10 : 0;

      let pwStatus: PostWinDisciplineStatus = 'Disciplined Winner';
      let pwSummary = `Won Month ${wonMonth} and continues paying on time (${postPct}% punctual)`;
      if (postWinUnpaid >= 1 || postAvgDelay >= 10 || prePct - postPct >= 25) {
        pwStatus = 'Post-Win Default Risk';
        pwSummary =
          postWinUnpaid >= 1
            ? `Won Month ${wonMonth}, now has ${postWinUnpaid} overdue month(s) after taking the pot`
            : `Paid ${prePct}% on time before winning M${wonMonth}, but slowed to +${postAvgDelay}d avg delay after winning`;
      } else if (postAvgDelay > 0 || postPct < 100) {
        pwStatus = 'Slight Delay After Win';
        pwSummary = `Won Month ${wonMonth}; minor payment delays (+${postAvgDelay}d avg) since winning`;
      }

      postWinDiscipline = {
        status: pwStatus,
        wonMonth,
        preWinOnTimePct: prePct,
        postWinOnTimePct: postPct,
        postWinUnpaidCount: postWinUnpaid,
        postWinAvgDelayDays: postAvgDelay,
        summary: pwSummary,
      };
    }

    const delayDays = cumulativeDue > 0 ? maxOverdueDays : avgLateDays;
    const delayLabel =
      cumulativeDue > 0
        ? maxOverdueDays > 0
          ? `${maxOverdueDays}d overdue`
          : 'Due this cycle'
        : avgLateDays > 0
        ? `+${avgLateDays}d avg delay`
        : '0d delay (on-time)';

    return {
      id: member.id,
      profileId: member.profile_id || null,
      name: memberName,
      ticket: ticketNumber,
      phone: phoneNumber,
      monthlyInstallment,
      score,
      onTimeCount,
      unpaidCount: unpaidPastDueCount,
      evaluatedMonthsCount,
      avgLateDays,
      status,
      totalExpectedToDate,
      totalPaid,
      cumulativeDue,
      monthsOverdue,
      delayDays,
      delayLabel,
      postWinDiscipline,
    };
  });
}

export function computeLaabaSeetuForecast(params: {
  totalValue: number;
  currentPool: number;
  concludedDiscounts: number[];
}): LaabaSeetuForecast {
  const totalValue = Math.max(0, Number(params.totalValue || 0));
  const currentPool = Math.max(0, Number(params.currentPool || 0));
  const validDiscounts = (params.concludedDiscounts || []).map((d) => Number(d || 0)).filter((d) => d > 0);

  if (totalValue <= 0) {
    return {
      totalValue: 0,
      currentPool,
      progressPct: 0,
      remainingAmountNeeded: 0,
      avgDiscountPerRound: 0,
      estimatedRoundsNeeded: 0,
      isReadyNow: false,
      summary: 'Chit pool value not configured yet',
    };
  }

  const progressPct = Math.min(100, Math.round((currentPool / totalValue) * 100));
  const remainingAmountNeeded = Math.max(0, totalValue - currentPool);
  const avgDiscountPerRound =
    validDiscounts.length > 0
      ? Math.round(validDiscounts.reduce((s, d) => s + d, 0) / validDiscounts.length)
      : 0;

  if (currentPool >= totalValue) {
    return {
      totalValue,
      currentPool,
      progressPct: 100,
      remainingAmountNeeded: 0,
      avgDiscountPerRound,
      estimatedRoundsNeeded: 0,
      isReadyNow: true,
      summary: 'Laaba Seetu Ready! Next auction month has ₹0 installment for all members.',
    };
  }

  if (avgDiscountPerRound <= 0) {
    return {
      totalValue,
      currentPool,
      progressPct,
      remainingAmountNeeded,
      avgDiscountPerRound: 0,
      estimatedRoundsNeeded: 0,
      isReadyNow: false,
      summary: `₹${remainingAmountNeeded.toLocaleString('en-IN')} needed for Laaba Seetu (no auction discounts yet).`,
    };
  }

  const estimatedRoundsNeeded = Math.ceil(remainingAmountNeeded / avgDiscountPerRound);
  return {
    totalValue,
    currentPool,
    progressPct,
    remainingAmountNeeded,
    avgDiscountPerRound,
    estimatedRoundsNeeded,
    isReadyNow: false,
    summary: `~${estimatedRoundsNeeded} more auction${estimatedRoundsNeeded === 1 ? '' : 's'} at avg ₹${avgDiscountPerRound.toLocaleString('en-IN')}/round until next Laaba Seetu free month.`,
  };
}
