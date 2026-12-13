/**
 * Auction Participation, Kai Iruppu Impact, Pot Urgency & Cross-Linked Master Analytics
 *
 * Derives per-subscriber and per-ticket metrics strictly from persisted
 * `auction_logs.bid_stream`, `group_members`, `chit_groups`, and cross-linked
 * payment reliability results.
 */

export type BidderCharacterTag =
  | 'Aggressive Contender'
  | 'Active Bidder'
  | 'Sniper Bidder'
  | 'Silent Observer'
  | 'Rare Participant'
  | 'New / No Data';

export type PredictionLabel = 'Likely' | 'Maybe' | 'Unlikely' | 'Already Won' | 'New';

export type PotUrgencyLevel = 'High' | 'Moderate' | 'Low' | 'Already Won' | 'New';

export type MasterStandingLabel =
  | 'Core Supporter'
  | 'Strong Contender'
  | 'Reliable Member'
  | 'Post-Win Risk'
  | 'Needs Follow-Up'
  | 'Watch Closely';

export interface NormalizedBid {
  id?: string;
  memberId?: string | null;
  ticketNumber?: number | null;
  amount: number;
  timestamp?: string | null;
}

export interface NormalizedAttendance {
  memberId?: string | null;
  profileId?: string | null;
  ticketNumber?: number | null;
  attended: boolean;
}

export interface NormalizedAuctionRound {
  id: string;
  groupId: string;
  month: number;
  totalValue: number;
  createdAt: string | null;
  winningMemberId: string | null;
  winningBidderId: string | null;
  winningDiscount: number;
  bids: NormalizedBid[];
  attendingMembers: NormalizedAttendance[];
  attendingMemberIds: string[];
}

export interface RoundParticipationEntry {
  month: number;
  attended: boolean;
  bidsCount: number;
  maxBidAmount: number;
  maxBidPct: number;
  won: boolean;
  reserveDeltaAmount: number;
}

export interface TicketAuctionBreakdown {
  groupMemberId: string;
  groupId: string;
  groupName: string;
  ticketNumber: number;
  aliasName: string | null;
  totalValue: number;
  eligibleRounds: number;
  attendedRounds: number;
  biddingRounds: number;
  totalBidsPlaced: number;
  highestBidAmount: number;
  highestBidPct: number;
  avgBidAmount: number;
  avgBidPct: number;
  kaiIruppuImpactAmount: number;
  kaiIruppuImpactPct: number;
  hasWon: boolean;
  wonRound: number | null;
  wonDiscount: number;
  roundHistory: RoundParticipationEntry[];
}

export interface CrossLinkedPaymentHealth {
  hasData: boolean;
  trustScore: number;
  status: 'Reliable' | 'Watch' | 'At risk';
  avgDelayDays: number;
  totalPendingDue: number;
  onTimeCount: number;
  evaluatedMonthsCount: number;
  postWinStatus: string;
  postWinSummary: string;
}

export interface MemberAuctionProfile {
  key: string;
  profileId: string | null;
  fullName: string;
  phoneNumber: string;
  ticketCount: number;
  activeEligibleTicketsCount: number;
  eligibleRounds: number;
  attendedRounds: number;
  biddingRounds: number;
  attendanceRatePct: number;
  biddingRatePct: number;
  totalBidsPlaced: number;
  avgBidsPerRound: number;
  highestBidAmount: number;
  highestBidPct: number;
  lowestBidAmount: number;
  avgBidAmount: number;
  avgBidPct: number;
  winsCount: number;
  avgWinningDiscountPct: number;
  kaiIruppuImpactAmount: number;
  kaiIruppuImpactPct: number;
  kaiIruppuWinContribution: number;
  kaiIruppuPushContribution: number;
  kaiIruppuImpactSummary: string;
  potUrgencyLevel: PotUrgencyLevel;
  potUrgencySummary: string;
  characterTag: BidderCharacterTag;
  characterSummary: string;
  predictionScore: number;
  predictionLabel: PredictionLabel;
  predictionReason: string;
  paymentHealth: CrossLinkedPaymentHealth;
  masterStanding: MasterStandingLabel;
  masterSummary: string;
  ticketBreakdowns: TicketAuctionBreakdown[];
}

export interface AuctionAnalyticsSummary {
  totalSubscribersEvaluated: number;
  totalConcludedRounds: number;
  totalGeneratedReserve: number;
  avgTurnoutPct: number;
  avgWinningDiscountPct: number;
  predictedLikelyCount: number;
  activeEligibleSubscribersCount: number;
  postWinRiskCount: number;
  paymentFollowUpCount: number;
  mostActiveBidderName: string | null;
  mostActiveBidderCount: number;
  topReserveContributorName: string | null;
  topReserveContributorAmount: number;
}

export interface ComputeAuctionAnalyticsInput {
  groups: any[];
  members: any[];
  auctionLogs: any[];
  selectedGroupId?: string;
  reliabilityByMemberId?: Map<string, any>;
}

function round1dp(val: number): number {
  return Math.round(val * 10) / 10;
}

function parseBidStream(rawStream: any): {
  bids: NormalizedBid[];
  attendingMembers: NormalizedAttendance[];
  attendingMemberIds: string[];
} {
  let parsed = rawStream;
  if (typeof rawStream === 'string') {
    try {
      parsed = JSON.parse(rawStream);
    } catch {
      parsed = null;
    }
  }

  let rawBids: any[] = [];
  let rawAttending: any[] = [];
  let rawAttendingIds: any[] = [];

  if (Array.isArray(parsed)) {
    rawBids = parsed;
  } else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.bids)) rawBids = parsed.bids;
    if (Array.isArray(parsed.attendingMembers)) rawAttending = parsed.attendingMembers;
    if (Array.isArray(parsed.attendingMemberIds)) rawAttendingIds = parsed.attendingMemberIds;
  }

  const bids: NormalizedBid[] = rawBids
    .filter((b) => b && typeof b === 'object')
    .map((b) => ({
      id: b.id,
      memberId: b.memberId ?? b.member_id ?? null,
      ticketNumber: b.ticketNumber !== undefined && b.ticketNumber !== null ? Number(b.ticketNumber) : null,
      amount: Math.max(0, Number(b.amount || 0)),
      timestamp: b.timestamp ?? null,
    }))
    .filter((b) => b.amount > 0);

  const attendingMembers: NormalizedAttendance[] = rawAttending
    .filter((a) => a && typeof a === 'object')
    .map((a) => ({
      memberId: a.memberId ?? a.member_id ?? null,
      profileId: a.profileId ?? a.profile_id ?? null,
      ticketNumber: a.ticketNumber !== undefined && a.ticketNumber !== null ? Number(a.ticketNumber) : null,
      attended: Boolean(a.attended),
    }));

  const attendingMemberIds: string[] = rawAttendingIds.filter((id): id is string => typeof id === 'string' && id.length > 0);

  return { bids, attendingMembers, attendingMemberIds };
}

function didMemberAttendRound(
  member: { id: string; profile_id?: string | null; ticket_number?: number },
  round: NormalizedAuctionRound,
  memberBidsInRound: NormalizedBid[],
  isWinnerInRound: boolean
): boolean {
  if (memberBidsInRound.length > 0 || isWinnerInRound) {
    return true;
  }
  if (round.attendingMemberIds.includes(member.id)) {
    return true;
  }
  const explicitRow = round.attendingMembers.find(
    (a) =>
      (a.memberId && a.memberId === member.id) ||
      (a.ticketNumber !== null && a.ticketNumber !== undefined && Number(a.ticketNumber) === Number(member.ticket_number))
  );
  if (explicitRow) {
    return Boolean(explicitRow.attended);
  }
  return false;
}

/**
 * Attributes each round's Kai Iruppu discount growth chronologically across bidders.
 * Sum of all tickets' deltas in a round equals that round's winningDiscount.
 */
function computeRoundReserveDeltas(
  round: NormalizedAuctionRound,
  groupMembersInGroup: any[]
): Map<string, number> {
  const deltaByMemberId = new Map<string, number>();

  const sortedBids = [...round.bids].sort((a, b) => a.amount - b.amount);
  let prevAmount = 0;

  sortedBids.forEach((b) => {
    const delta = Math.max(0, b.amount - prevAmount);
    if (b.amount > prevAmount) prevAmount = b.amount;

    const matched = groupMembersInGroup.find(
      (m) =>
        (b.memberId && m.id === b.memberId) ||
        (!b.memberId && b.ticketNumber !== null && Number(b.ticketNumber) === Number(m.ticket_number))
    );
    if (matched) {
      deltaByMemberId.set(matched.id, (deltaByMemberId.get(matched.id) || 0) + delta);
    }
  });

  // Attribute any remaining winningDiscount (e.g. legacy rounds without bid_stream) to the winner
  if (round.winningDiscount > prevAmount) {
    const remainder = round.winningDiscount - prevAmount;
    const winner = groupMembersInGroup.find(
      (m) =>
        (round.winningMemberId && m.id === round.winningMemberId) ||
        (!round.winningMemberId && round.winningBidderId && m.profile_id === round.winningBidderId)
    );
    if (winner) {
      deltaByMemberId.set(winner.id, (deltaByMemberId.get(winner.id) || 0) + remainder);
    }
  }

  return deltaByMemberId;
}

function classifyCharacter(params: {
  eligibleRounds: number;
  attendanceRatePct: number;
  biddingRatePct: number;
  biddingRounds: number;
  avgBidsPerRound: number;
  highestBidPct: number;
  winsCount: number;
}): { tag: BidderCharacterTag; summary: string } {
  const {
    eligibleRounds,
    attendanceRatePct,
    biddingRatePct,
    biddingRounds,
    avgBidsPerRound,
    highestBidPct,
    winsCount,
  } = params;

  if (eligibleRounds === 0) {
    return { tag: 'New / No Data', summary: 'No concluded auctions yet for this subscriber' };
  }
  if (biddingRatePct >= 50 && (avgBidsPerRound >= 2.5 || highestBidPct >= 25)) {
    return { tag: 'Aggressive Contender', summary: 'Bids often and pushes hard in auctions' };
  }
  if (biddingRounds >= 1 && avgBidsPerRound <= 1.5 && (winsCount >= 1 || highestBidPct >= 15)) {
    return { tag: 'Sniper Bidder', summary: 'Places few, targeted high-value bids' };
  }
  if (biddingRatePct >= 35) {
    return { tag: 'Active Bidder', summary: 'Regularly participates and places bids' };
  }
  if (attendanceRatePct >= 60 && biddingRounds === 0) {
    return { tag: 'Silent Observer', summary: 'Attends auctions regularly without bidding' };
  }
  if (biddingRounds >= 1) {
    return { tag: 'Active Bidder', summary: 'Occasionally steps in to place bids' };
  }
  return { tag: 'Rare Participant', summary: 'Rarely attends or bids in auctions' };
}

function predictParticipation(params: {
  activeEligibleTicketsCount: number;
  activeRoundsChronological: RoundParticipationEntry[];
}): { score: number; label: PredictionLabel; reason: string } {
  const { activeEligibleTicketsCount, activeRoundsChronological } = params;

  if (activeEligibleTicketsCount === 0) {
    return {
      score: 0,
      label: 'Already Won',
      reason: 'Won all enrolled tickets',
    };
  }

  const totalEligible = activeRoundsChronological.length;
  if (totalEligible === 0) {
    return {
      score: 50,
      label: 'New',
      reason: 'No completed auctions yet',
    };
  }

  const attendedCount = activeRoundsChronological.filter((r) => r.attended).length;
  const biddingCount = activeRoundsChronological.filter((r) => r.bidsCount > 0).length;

  const overallRate = attendedCount / totalEligible;
  const activeBidRate = biddingCount / totalEligible;

  const recentSlice = activeRoundsChronological.slice(-3).reverse();
  const rawWeights = [0.5, 0.3, 0.2];
  let weightedSum = 0;
  let weightTotal = 0;
  recentSlice.forEach((entry, idx) => {
    const w = rawWeights[idx] ?? 0.2;
    weightedSum += (entry.attended ? 1 : 0) * w;
    weightTotal += w;
  });
  const recencyRate = weightTotal > 0 ? weightedSum / weightTotal : overallRate;

  const score = Math.max(
    0,
    Math.min(100, Math.round((overallRate * 0.4 + recencyRate * 0.4 + activeBidRate * 0.2) * 100))
  );

  let label: PredictionLabel = 'Unlikely';
  if (score >= 70) label = 'Likely';
  else if (score >= 40) label = 'Maybe';

  const recentAttended = recentSlice.filter((r) => r.attended).length;
  const reason = `Attended ${attendedCount}/${totalEligible} rounds (${recentAttended}/${recentSlice.length} recent)`;

  return { score, label, reason };
}

function evaluatePotUrgency(params: {
  activeEligibleTicketsCount: number;
  activeRoundsChronological: RoundParticipationEntry[];
}): { level: PotUrgencyLevel; summary: string } {
  const { activeEligibleTicketsCount, activeRoundsChronological } = params;

  if (activeEligibleTicketsCount === 0) {
    return { level: 'Already Won', summary: 'Already claimed prize pot on all tickets' };
  }
  if (activeRoundsChronological.length === 0) {
    return { level: 'New', summary: 'No completed auctions yet to gauge urgency' };
  }

  const bidRounds = activeRoundsChronological.filter((r) => r.bidsCount > 0);
  if (bidRounds.length === 0) {
    return { level: 'Low', summary: 'Has not placed a bid for the prize pot yet' };
  }

  const latest = bidRounds[bidRounds.length - 1];
  const earlier = bidRounds.slice(0, -1);
  const earlierAvgPct =
    earlier.length > 0 ? earlier.reduce((s, r) => s + r.maxBidPct, 0) / earlier.length : 0;

  if (
    latest.maxBidPct >= 22 ||
    (earlier.length > 0 && latest.maxBidPct - earlierAvgPct >= 5) ||
    latest.bidsCount >= 3
  ) {
    const jumpNote =
      earlier.length > 0 && latest.maxBidPct > earlierAvgPct
        ? ` (up from ${round1dp(earlierAvgPct)}% avg)`
        : '';
    return {
      level: 'High',
      summary: `Strong urgency — bid reached ${latest.maxBidPct}%${jumpNote}; likely wants the next pot`,
    };
  }

  if (latest.maxBidPct >= 12 || bidRounds.length >= 2) {
    return {
      level: 'Moderate',
      summary: `Steady interest — bids around ${latest.maxBidPct}% without over-discounting`,
    };
  }

  return {
    level: 'Low',
    summary: `Mild interest — only small bids (${latest.maxBidPct}%) so far`,
  };
}

function buildMasterAssessment(params: {
  paymentHealth: CrossLinkedPaymentHealth;
  kaiIruppuImpactAmount: number;
  kaiIruppuImpactPct: number;
  potUrgencyLevel: PotUrgencyLevel;
  eligibleRounds: number;
}): { standing: MasterStandingLabel; summary: string } {
  const { paymentHealth, kaiIruppuImpactAmount, kaiIruppuImpactPct, potUrgencyLevel, eligibleRounds } = params;

  if (paymentHealth.hasData && paymentHealth.postWinStatus === 'Post-Win Default Risk') {
    return {
      standing: 'Post-Win Risk',
      summary: `${paymentHealth.postWinSummary}. Follow up immediately on dues.`,
    };
  }

  if (paymentHealth.hasData && (paymentHealth.status === 'At risk' || paymentHealth.totalPendingDue > 0)) {
    return {
      standing: 'Needs Follow-Up',
      summary: `Has ₹${paymentHealth.totalPendingDue.toLocaleString('en-IN')} unpaid dues${
        paymentHealth.avgDelayDays > 0 ? ` (+${paymentHealth.avgDelayDays}d delay)` : ''
      }. Remind before next auction.`,
    };
  }

  if (
    (!paymentHealth.hasData || paymentHealth.status === 'Reliable') &&
    (kaiIruppuImpactPct >= 10 || kaiIruppuImpactAmount >= 25000)
  ) {
    return {
      standing: 'Core Supporter',
      summary: `Pays reliably on time and actively helps build Kai Iruppu (₹${kaiIruppuImpactAmount.toLocaleString('en-IN')} / ${kaiIruppuImpactPct}% of reserve).`,
    };
  }

  if (potUrgencyLevel === 'High' && (!paymentHealth.hasData || paymentHealth.status === 'Reliable')) {
    return {
      standing: 'Strong Contender',
      summary: 'Reliable payer showing strong urgency to win the next auction.',
    };
  }

  if (paymentHealth.hasData && paymentHealth.status === 'Watch') {
    return {
      standing: 'Watch Closely',
      summary: `Occasional payment delay (+${paymentHealth.avgDelayDays}d avg); keep an eye on monthly dues.`,
    };
  }

  if (eligibleRounds === 0 && !paymentHealth.hasData) {
    return {
      standing: 'Reliable Member',
      summary: 'New subscriber — waiting for completed auctions and payment history.',
    };
  }

  return {
    standing: 'Reliable Member',
    summary: `Pays on time (${paymentHealth.trustScore}/100 trust) with steady participation.`,
  };
}

export function computeAuctionAnalytics(input: ComputeAuctionAnalyticsInput): {
  members: MemberAuctionProfile[];
  summary: AuctionAnalyticsSummary;
} {
  const { groups = [], members = [], auctionLogs = [], selectedGroupId, reliabilityByMemberId } = input;

  const groupMap = new Map<string, any>();
  groups.forEach((g) => {
    if (g?.id) groupMap.set(g.id, g);
  });

  const filteredMembers =
    selectedGroupId && selectedGroupId !== 'all'
      ? members.filter((m) => m.group_id === selectedGroupId)
      : members;

  const normalizedRoundsByGroup = new Map<string, NormalizedAuctionRound[]>();
  const allConcludedRounds: NormalizedAuctionRound[] = [];

  (auctionLogs || []).forEach((l) => {
    if (!l || !l.group_id) return;
    if (selectedGroupId && selectedGroupId !== 'all' && l.group_id !== selectedGroupId) return;
    const month = Number(l.month || 0);
    if (month <= 0) return;

    const grp = groupMap.get(l.group_id);
    const totalValue = Math.max(0, Number(grp?.total_value ?? grp?.totalValue ?? 0));
    const parsedStream = parseBidStream(l.bid_stream);

    const round: NormalizedAuctionRound = {
      id: l.id || `${l.group_id}-m${month}`,
      groupId: l.group_id,
      month,
      totalValue,
      createdAt: l.created_at || null,
      winningMemberId: l.winning_member_id || null,
      winningBidderId: l.winning_bidder_id || null,
      winningDiscount: Math.max(0, Number(l.winning_discount ?? l.winning_bid ?? 0)),
      bids: parsedStream.bids,
      attendingMembers: parsedStream.attendingMembers,
      attendingMemberIds: parsedStream.attendingMemberIds,
    };

    allConcludedRounds.push(round);
    const arr = normalizedRoundsByGroup.get(l.group_id) || [];
    arr.push(round);
    normalizedRoundsByGroup.set(l.group_id, arr);
  });

  normalizedRoundsByGroup.forEach((arr) => {
    arr.sort((a, b) => a.month - b.month);
  });

  // Precompute reserve deltas per round across all members in each group
  const roundDeltasMap = new Map<string, Map<string, number>>();
  let totalGeneratedReserve = 0;
  normalizedRoundsByGroup.forEach((rounds, gId) => {
    const groupMembersList = members.filter((m) => m.group_id === gId);
    rounds.forEach((r) => {
      totalGeneratedReserve += r.winningDiscount;
      roundDeltasMap.set(r.id, computeRoundReserveDeltas(r, groupMembersList));
    });
  });

  // Group enrolled tickets by subscriber (`profile_id` or isolated `member:<id>` for unlinked slots)
  const subscriberGroups = new Map<
    string,
    {
      profileId: string | null;
      fullName: string;
      phoneNumber: string;
      tickets: any[];
    }
  >();

  filteredMembers.forEach((m) => {
    if (!m || !m.id) return;
    const prof = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    const key = m.profile_id ? String(m.profile_id) : `member:${m.id}`;
    const fullName = prof?.full_name || m.alias_name || `Ticket #${m.ticket_number || '?'}`;
    const phoneNumber = prof?.phone_number || '';

    const existing = subscriberGroups.get(key);
    if (existing) {
      existing.tickets.push(m);
      if (!existing.phoneNumber && phoneNumber) existing.phoneNumber = phoneNumber;
    } else {
      subscriberGroups.set(key, {
        profileId: m.profile_id || null,
        fullName,
        phoneNumber,
        tickets: [m],
      });
    }
  });

  const subscriberProfiles: MemberAuctionProfile[] = [];

  subscriberGroups.forEach((sub, key) => {
    const ticketBreakdowns: TicketAuctionBreakdown[] = [];
    const allBidsForSubscriber: { amount: number; pct: number }[] = [];
    const activeRoundsForPrediction: RoundParticipationEntry[] = [];

    let totalEligibleRounds = 0;
    let totalAttendedRounds = 0;
    let totalBiddingRounds = 0;
    let activeEligibleTicketsCount = 0;
    let winsCount = 0;
    let winningDiscountPctSum = 0;
    let winningDiscountCount = 0;
    let kaiIruppuImpactAmount = 0;
    let kaiIruppuWinContribution = 0;
    let kaiIruppuPushContribution = 0;

    // Aggregate cross-linked reliability across subscriber's tickets
    const ticketReliabilityRows: any[] = [];

    sub.tickets.forEach((ticket) => {
      if (reliabilityByMemberId?.has(ticket.id)) {
        ticketReliabilityRows.push(reliabilityByMemberId.get(ticket.id));
      }

      const grp = groupMap.get(ticket.group_id);
      const groupName = grp?.name || 'Chit Group';
      const totalValue = Math.max(0, Number(grp?.total_value ?? grp?.totalValue ?? 0));
      const groupRounds = normalizedRoundsByGroup.get(ticket.group_id) || [];

      const winningRoundObj = groupRounds.find(
        (r) =>
          (r.winningMemberId && r.winningMemberId === ticket.id) ||
          (!r.winningMemberId &&
            ticket.profile_id &&
            r.winningBidderId === ticket.profile_id &&
            (r.bids.length === 0 || r.bids.some((b) => Number(b.ticketNumber) === Number(ticket.ticket_number))))
      );

      const wonRound = winningRoundObj ? winningRoundObj.month : null;
      const hasWon = Boolean(ticket.has_won_regular || wonRound !== null);

      if (!hasWon) {
        activeEligibleTicketsCount += 1;
      }

      const eligibleGroupRounds =
        wonRound !== null ? groupRounds.filter((r) => r.month <= wonRound) : groupRounds;

      const roundHistory: RoundParticipationEntry[] = [];
      let tAttended = 0;
      let tBiddingRounds = 0;
      let tReserveImpact = 0;
      const tBidAmounts: number[] = [];
      const tBidPcts: number[] = [];

      eligibleGroupRounds.forEach((round) => {
        const bidsForTicket = round.bids.filter(
          (b) =>
            (b.memberId && b.memberId === ticket.id) ||
            (!b.memberId && b.ticketNumber !== null && Number(b.ticketNumber) === Number(ticket.ticket_number))
        );

        const isWinnerHere =
          (round.winningMemberId && round.winningMemberId === ticket.id) ||
          (wonRound !== null && round.month === wonRound);

        const attended = didMemberAttendRound(ticket, round, bidsForTicket, Boolean(isWinnerHere));
        const bidsCount = bidsForTicket.length;
        const maxBidAmount = bidsCount > 0 ? Math.max(...bidsForTicket.map((b) => b.amount)) : 0;
        const maxBidPct = totalValue > 0 && maxBidAmount > 0 ? round1dp((maxBidAmount / totalValue) * 100) : 0;

        const roundDelta = roundDeltasMap.get(round.id)?.get(ticket.id) || 0;
        tReserveImpact += roundDelta;
        kaiIruppuImpactAmount += roundDelta;
        if (isWinnerHere) {
          kaiIruppuWinContribution += roundDelta;
        } else {
          kaiIruppuPushContribution += roundDelta;
        }

        if (attended) tAttended += 1;
        if (bidsCount > 0) tBiddingRounds += 1;

        bidsForTicket.forEach((b) => {
          const pct = totalValue > 0 ? (b.amount / totalValue) * 100 : 0;
          tBidAmounts.push(b.amount);
          tBidPcts.push(pct);
          allBidsForSubscriber.push({ amount: b.amount, pct });
        });

        const entry: RoundParticipationEntry = {
          month: round.month,
          attended,
          bidsCount,
          maxBidAmount,
          maxBidPct,
          won: Boolean(isWinnerHere),
          reserveDeltaAmount: roundDelta,
        };
        roundHistory.push(entry);

        if (!hasWon) {
          activeRoundsForPrediction.push(entry);
        }
      });

      const tTotalBids = tBidAmounts.length;
      const tHighestBid = tTotalBids > 0 ? Math.max(...tBidAmounts) : 0;
      const tHighestBidPct = tTotalBids > 0 ? round1dp(Math.max(...tBidPcts)) : 0;
      const tAvgBidAmount = tTotalBids > 0 ? Math.round(tBidAmounts.reduce((s, v) => s + v, 0) / tTotalBids) : 0;
      const tAvgBidPct = tTotalBids > 0 ? round1dp(tBidPcts.reduce((s, v) => s + v, 0) / tTotalBids) : 0;
      const tReservePct = totalGeneratedReserve > 0 ? round1dp((tReserveImpact / totalGeneratedReserve) * 100) : 0;

      if (hasWon) {
        winsCount += 1;
        if (winningRoundObj && totalValue > 0) {
          winningDiscountPctSum += (winningRoundObj.winningDiscount / totalValue) * 100;
          winningDiscountCount += 1;
        }
      }

      totalEligibleRounds += eligibleGroupRounds.length;
      totalAttendedRounds += tAttended;
      totalBiddingRounds += tBiddingRounds;

      ticketBreakdowns.push({
        groupMemberId: ticket.id,
        groupId: ticket.group_id,
        groupName,
        ticketNumber: Number(ticket.ticket_number || 0),
        aliasName: ticket.alias_name || null,
        totalValue,
        eligibleRounds: eligibleGroupRounds.length,
        attendedRounds: tAttended,
        biddingRounds: tBiddingRounds,
        totalBidsPlaced: tTotalBids,
        highestBidAmount: tHighestBid,
        highestBidPct: tHighestBidPct,
        avgBidAmount: tAvgBidAmount,
        avgBidPct: tAvgBidPct,
        kaiIruppuImpactAmount: tReserveImpact,
        kaiIruppuImpactPct: tReservePct,
        hasWon,
        wonRound,
        wonDiscount: winningRoundObj?.winningDiscount || 0,
        roundHistory,
      });
    });

    const totalBidsPlaced = allBidsForSubscriber.length;
    const attendanceRatePct = totalEligibleRounds > 0 ? Math.round((totalAttendedRounds / totalEligibleRounds) * 100) : 0;
    const biddingRatePct = totalEligibleRounds > 0 ? Math.round((totalBiddingRounds / totalEligibleRounds) * 100) : 0;
    const avgBidsPerRound = totalBiddingRounds > 0 ? round1dp(totalBidsPlaced / totalBiddingRounds) : 0;
    const highestBidAmount = totalBidsPlaced > 0 ? Math.max(...allBidsForSubscriber.map((b) => b.amount)) : 0;
    const lowestBidAmount = totalBidsPlaced > 0 ? Math.min(...allBidsForSubscriber.map((b) => b.amount)) : 0;
    const highestBidPct = totalBidsPlaced > 0 ? round1dp(Math.max(...allBidsForSubscriber.map((b) => b.pct))) : 0;
    const avgBidAmount =
      totalBidsPlaced > 0
        ? Math.round(allBidsForSubscriber.reduce((s, b) => s + b.amount, 0) / totalBidsPlaced)
        : 0;
    const avgBidPct =
      totalBidsPlaced > 0
        ? round1dp(allBidsForSubscriber.reduce((s, b) => s + b.pct, 0) / totalBidsPlaced)
        : 0;
    const avgWinningDiscountPct =
      winningDiscountCount > 0 ? round1dp(winningDiscountPctSum / winningDiscountCount) : 0;

    const kaiIruppuImpactPct =
      totalGeneratedReserve > 0 ? round1dp((kaiIruppuImpactAmount / totalGeneratedReserve) * 100) : 0;

    let kaiIruppuImpactSummary = 'Has not pushed the Kai Iruppu reserve yet.';
    if (kaiIruppuImpactAmount > 0) {
      if (kaiIruppuWinContribution > 0 && kaiIruppuPushContribution > 0) {
        kaiIruppuImpactSummary = `Added ₹${kaiIruppuImpactAmount.toLocaleString('en-IN')} (${kaiIruppuImpactPct}% of reserve) — ₹${kaiIruppuWinContribution.toLocaleString('en-IN')} from wins + ₹${kaiIruppuPushContribution.toLocaleString('en-IN')} pushing bids higher.`;
      } else if (kaiIruppuWinContribution > 0) {
        kaiIruppuImpactSummary = `Added ₹${kaiIruppuImpactAmount.toLocaleString('en-IN')} (${kaiIruppuImpactPct}% of reserve) from winning discount(s).`;
      } else {
        kaiIruppuImpactSummary = `Pushed winning bids up by ₹${kaiIruppuImpactAmount.toLocaleString('en-IN')} (${kaiIruppuImpactPct}% of reserve) toward Laaba Seetu even without winning.`;
      }
    }

    const character = classifyCharacter({
      eligibleRounds: totalEligibleRounds,
      attendanceRatePct,
      biddingRatePct,
      biddingRounds: totalBiddingRounds,
      avgBidsPerRound,
      highestBidPct,
      winsCount,
    });

    const prediction = predictParticipation({
      activeEligibleTicketsCount,
      activeRoundsChronological: activeRoundsForPrediction,
    });

    const potUrgency = evaluatePotUrgency({
      activeEligibleTicketsCount,
      activeRoundsChronological: activeRoundsForPrediction,
    });

    // Build cross-linked payment health
    let paymentHealth: CrossLinkedPaymentHealth = {
      hasData: false,
      trustScore: 100,
      status: 'Reliable',
      avgDelayDays: 0,
      totalPendingDue: 0,
      onTimeCount: 0,
      evaluatedMonthsCount: 0,
      postWinStatus: winsCount > 0 ? 'Too Early' : 'Not Won Yet',
      postWinSummary: winsCount > 0 ? 'Post-win payment check pending next cycle' : 'Has not taken a prize pot yet',
    };

    if (ticketReliabilityRows.length > 0) {
      const avgScore = Math.round(
        ticketReliabilityRows.reduce((s, r) => s + Number(r.score || 0), 0) / ticketReliabilityRows.length
      );
      const totalPendingDue = ticketReliabilityRows.reduce((s, r) => s + Number(r.cumulativeDue || 0), 0);
      const onTimeCount = ticketReliabilityRows.reduce((s, r) => s + Number(r.onTimeCount || 0), 0);
      const evaluatedMonthsCount = ticketReliabilityRows.reduce((s, r) => s + Number(r.evaluatedMonthsCount || 0), 0);
      const avgDelayDays = round1dp(
        ticketReliabilityRows.reduce((s, r) => s + Number(r.avgLateDays || 0), 0) / ticketReliabilityRows.length
      );

      let worstStatus: 'Reliable' | 'Watch' | 'At risk' = 'Reliable';
      if (ticketReliabilityRows.some((r) => r.status === 'At risk')) worstStatus = 'At risk';
      else if (ticketReliabilityRows.some((r) => r.status === 'Watch')) worstStatus = 'Watch';

      const pwPriority: Record<string, number> = {
        'Post-Win Default Risk': 1,
        'Slight Delay After Win': 2,
        'Disciplined Winner': 3,
        'Too Early': 4,
        'Not Won Yet': 5,
      };
      const sortedPw = [...ticketReliabilityRows].sort(
        (a, b) => (pwPriority[a.postWinDiscipline?.status] || 5) - (pwPriority[b.postWinDiscipline?.status] || 5)
      );
      const topPw = sortedPw[0]?.postWinDiscipline;

      paymentHealth = {
        hasData: true,
        trustScore: avgScore,
        status: worstStatus,
        avgDelayDays,
        totalPendingDue,
        onTimeCount,
        evaluatedMonthsCount,
        postWinStatus: topPw?.status || 'Not Won Yet',
        postWinSummary: topPw?.summary || 'No payment delays detected',
      };
    }

    const master = buildMasterAssessment({
      paymentHealth,
      kaiIruppuImpactAmount,
      kaiIruppuImpactPct,
      potUrgencyLevel: potUrgency.level,
      eligibleRounds: totalEligibleRounds,
    });

    subscriberProfiles.push({
      key,
      profileId: sub.profileId,
      fullName: sub.fullName,
      phoneNumber: sub.phoneNumber,
      ticketCount: sub.tickets.length,
      activeEligibleTicketsCount,
      eligibleRounds: totalEligibleRounds,
      attendedRounds: totalAttendedRounds,
      biddingRounds: totalBiddingRounds,
      attendanceRatePct,
      biddingRatePct,
      totalBidsPlaced,
      avgBidsPerRound,
      highestBidAmount,
      highestBidPct,
      lowestBidAmount,
      avgBidAmount,
      avgBidPct,
      winsCount,
      avgWinningDiscountPct,
      kaiIruppuImpactAmount,
      kaiIruppuImpactPct,
      kaiIruppuWinContribution,
      kaiIruppuPushContribution,
      kaiIruppuImpactSummary,
      potUrgencyLevel: potUrgency.level,
      potUrgencySummary: potUrgency.summary,
      characterTag: character.tag,
      characterSummary: character.summary,
      predictionScore: prediction.score,
      predictionLabel: prediction.label,
      predictionReason: prediction.reason,
      paymentHealth,
      masterStanding: master.standing,
      masterSummary: master.summary,
      ticketBreakdowns,
    });
  });

  subscriberProfiles.sort((a, b) => a.fullName.localeCompare(b.fullName));

  const profilesWithRounds = subscriberProfiles.filter((p) => p.eligibleRounds > 0);
  const avgTurnoutPct =
    profilesWithRounds.length > 0
      ? Math.round(profilesWithRounds.reduce((s, p) => s + p.attendanceRatePct, 0) / profilesWithRounds.length)
      : 0;

  const roundsWithValidValue = allConcludedRounds.filter((r) => r.totalValue > 0);
  const avgWinningDiscountPct =
    roundsWithValidValue.length > 0
      ? round1dp(
          roundsWithValidValue.reduce((s, r) => s + (r.winningDiscount / r.totalValue) * 100, 0) /
            roundsWithValidValue.length
        )
      : 0;

  const activeEligibleSubscribers = subscriberProfiles.filter((p) => p.activeEligibleTicketsCount > 0);
  const predictedLikelyCount = activeEligibleSubscribers.filter((p) => p.predictionLabel === 'Likely').length;
  const postWinRiskCount = subscriberProfiles.filter(
    (p) => p.paymentHealth.postWinStatus === 'Post-Win Default Risk'
  ).length;
  const paymentFollowUpCount = subscriberProfiles.filter(
    (p) => p.masterStanding === 'Needs Follow-Up' || p.masterStanding === 'Post-Win Risk'
  ).length;

  let mostActiveBidderName: string | null = null;
  let mostActiveBidderCount = 0;
  let topReserveContributorName: string | null = null;
  let topReserveContributorAmount = 0;

  subscriberProfiles.forEach((p) => {
    if (p.totalBidsPlaced > mostActiveBidderCount) {
      mostActiveBidderCount = p.totalBidsPlaced;
      mostActiveBidderName = p.fullName;
    }
    if (p.kaiIruppuImpactAmount > topReserveContributorAmount) {
      topReserveContributorAmount = p.kaiIruppuImpactAmount;
      topReserveContributorName = p.fullName;
    }
  });

  return {
    members: subscriberProfiles,
    summary: {
      totalSubscribersEvaluated: subscriberProfiles.length,
      totalConcludedRounds: allConcludedRounds.length,
      totalGeneratedReserve,
      avgTurnoutPct,
      avgWinningDiscountPct,
      predictedLikelyCount,
      activeEligibleSubscribersCount: activeEligibleSubscribers.length,
      postWinRiskCount,
      paymentFollowUpCount,
      mostActiveBidderName,
      mostActiveBidderCount,
      topReserveContributorName,
      topReserveContributorAmount,
    },
  };
}
