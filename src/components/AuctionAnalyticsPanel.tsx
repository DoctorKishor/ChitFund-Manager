'use client';

import React, { useMemo, useState } from 'react';
import {
  Users,
  Search,
  Sparkles,
  Award,
  Gavel,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Trophy,
  ArrowUpDown,
  Coins,
  ShieldCheck,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import {
  computeAuctionAnalytics,
  MemberAuctionProfile,
  BidderCharacterTag,
  PredictionLabel,
  PotUrgencyLevel,
  MasterStandingLabel,
} from '@/utils/auctionAnalytics';
import {
  computeGroupReliabilityMetrics,
  computeLaabaSeetuForecast,
  MemberReliabilityResult,
  PostWinDisciplineStatus,
} from '@/utils/reportReliability';

export interface AuctionAnalyticsPanelProps {
  chitGroups: any[];
  groupMembers: any[];
  auctionLogs: any[];
  transactions?: any[];
  formatCurrency?: (val: number) => string;
}

type QuickFilter = 'all' | 'likely' | 'reserve_drivers' | 'post_win_risk' | 'quiet_or_rare';
type SortField = 'name' | 'attendance' | 'prediction' | 'kaiImpact' | 'highestBidPct' | 'trustScore';

const defaultFormatINR = (val: number) => `₹${Math.round(val || 0).toLocaleString('en-IN')}`;

function getCharacterBadgeClasses(tag: BidderCharacterTag): string {
  switch (tag) {
    case 'Aggressive Contender':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Sniper Bidder':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Active Bidder':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'Silent Observer':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Rare Participant':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getPredictionBadgeClasses(label: PredictionLabel): string {
  switch (label) {
    case 'Likely':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Maybe':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Unlikely':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Already Won':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

function getPotUrgencyBadgeClasses(level: PotUrgencyLevel): string {
  switch (level) {
    case 'High':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Moderate':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Low':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Already Won':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

function getMasterStandingClasses(standing: MasterStandingLabel): string {
  switch (standing) {
    case 'Core Supporter':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Post-Win Risk':
    case 'Needs Follow-Up':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Watch Closely':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Strong Contender':
    case 'Reliable Member':
    default:
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  }
}

function getPostWinClasses(status: PostWinDisciplineStatus | string): string {
  switch (status) {
    case 'Disciplined Winner':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Slight Delay After Win':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Post-Win Default Risk':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Too Early':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Not Won Yet':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function getPaymentStatusClasses(status: 'Reliable' | 'Watch' | 'At risk'): string {
  switch (status) {
    case 'Reliable':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Watch':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'At risk':
    default:
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

export default function AuctionAnalyticsPanel({
  chitGroups,
  groupMembers,
  auctionLogs,
  transactions = [],
  formatCurrency = defaultFormatINR,
}: AuctionAnalyticsPanelProps) {
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sortBy, setSortBy] = useState<SortField>('kaiImpact');
  const [sortDesc, setSortDesc] = useState<boolean>(true);
  const [expandedMemberKey, setExpandedMemberKey] = useState<string | null>(null);

  // Cross-link canonical payment reliability + post-win discipline per ticket
  const reliabilityByMemberId = useMemo(() => {
    const map = new Map<string, MemberReliabilityResult>();
    const targetGroups =
      selectedGroupFilter === 'all'
        ? chitGroups
        : chitGroups.filter((g) => g.id === selectedGroupFilter);

    targetGroups.forEach((group) => {
      const membersOfGroup = groupMembers.filter((m) => m.group_id === group.id);
      if (membersOfGroup.length === 0) return;
      const results = computeGroupReliabilityMetrics({
        group,
        members: membersOfGroup,
        transactions,
        auctionLogs,
      });
      results.forEach((res) => map.set(res.id, res));
    });

    return map;
  }, [chitGroups, groupMembers, transactions, auctionLogs, selectedGroupFilter]);

  const analytics = useMemo(() => {
    return computeAuctionAnalytics({
      groups: chitGroups,
      members: groupMembers,
      auctionLogs,
      selectedGroupId: selectedGroupFilter,
      reliabilityByMemberId,
    });
  }, [chitGroups, groupMembers, auctionLogs, selectedGroupFilter, reliabilityByMemberId]);

  // Group-level Laaba Seetu forecasts
  const laabaForecasts = useMemo(() => {
    const targetGroups =
      selectedGroupFilter === 'all'
        ? chitGroups
        : chitGroups.filter((g) => g.id === selectedGroupFilter);

    return targetGroups.map((g) => {
      const gLogs = auctionLogs.filter((a) => a.group_id === g.id && Number(a.month || 0) >= 1);
      const concludedDiscounts = gLogs
        .map((a) => Number(a.winning_discount || 0))
        .filter((d) => d > 0);
      const forecast = computeLaabaSeetuForecast({
        totalValue: Number(g.total_value || 0),
        currentPool: Number(g.kai_iruppu_pool || 0),
        concludedDiscounts,
      });
      return {
        groupId: g.id,
        groupName: g.name,
        ...forecast,
      };
    });
  }, [chitGroups, auctionLogs, selectedGroupFilter]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = analytics.members.filter((m) => {
      if (q) {
        const matchesName = m.fullName.toLowerCase().includes(q);
        const matchesPhone = m.phoneNumber.toLowerCase().includes(q);
        const matchesTicket = m.ticketBreakdowns.some((t) => `#${t.ticketNumber}`.includes(q) || String(t.ticketNumber) === q);
        if (!matchesName && !matchesPhone && !matchesTicket) return false;
      }

      if (quickFilter === 'likely') {
        return m.predictionLabel === 'Likely';
      }
      if (quickFilter === 'reserve_drivers') {
        return m.kaiIruppuImpactAmount > 0;
      }
      if (quickFilter === 'post_win_risk') {
        return (
          m.paymentHealth.postWinStatus === 'Post-Win Default Risk' ||
          m.paymentHealth.postWinStatus === 'Slight Delay After Win' ||
          m.masterStanding === 'Post-Win Risk' ||
          m.masterStanding === 'Needs Follow-Up'
        );
      }
      if (quickFilter === 'quiet_or_rare') {
        return m.characterTag === 'Silent Observer' || m.characterTag === 'Rare Participant';
      }
      return true;
    });

    list.sort((a, b) => {
      let diff = 0;
      switch (sortBy) {
        case 'name':
          diff = a.fullName.localeCompare(b.fullName);
          break;
        case 'attendance':
          diff = a.attendanceRatePct - b.attendanceRatePct;
          break;
        case 'prediction':
          diff = a.predictionScore - b.predictionScore;
          break;
        case 'highestBidPct':
          diff = a.highestBidPct - b.highestBidPct;
          break;
        case 'trustScore':
          diff = a.paymentHealth.trustScore - b.paymentHealth.trustScore;
          break;
        case 'kaiImpact':
        default:
          diff = a.kaiIruppuImpactAmount - b.kaiIruppuImpactAmount;
          if (diff === 0) diff = a.totalBidsPlaced - b.totalBidsPlaced;
          break;
      }
      return sortDesc ? -diff : diff;
    });

    return list;
  }, [analytics.members, searchQuery, quickFilter, sortBy, sortDesc]);

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortDesc(field !== 'name');
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedMemberKey((prev) => (prev === key ? null : key));
  };

  const renderExpandedDetails = (m: MemberAuctionProfile) => (
    <div className="bg-slate-50/90 border-t border-slate-200 p-4 sm:p-5 space-y-4">
      {/* Master Takeaway Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
        <div className="space-y-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 block">
            Overall Member Summary
          </span>
          <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">
            {m.masterSummary}
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-extrabold border shrink-0 self-start sm:self-center ${getMasterStandingClasses(m.masterStanding)}`}>
          {m.masterStanding}
        </span>
      </div>

      {/* Clear 3-Box Master Report */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Box 1: Attendance, Next Auction & Pot Urgency */}
        <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 space-y-3 shadow-2xs flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                1. Attendance &amp; Next Auction
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPredictionBadgeClasses(m.predictionLabel)}`}>
                {m.predictionLabel === 'Already Won' || m.predictionLabel === 'New'
                  ? m.predictionLabel
                  : `${m.predictionLabel} (${m.predictionScore}%)`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-indigo-50/60 rounded-xl p-2.5">
                <span className="text-xs text-slate-600 block">Rounds Attended</span>
                <strong className="text-base font-black text-slate-900">
                  {m.attendedRounds} / {m.eligibleRounds}
                </strong>
                <span className="text-xs text-indigo-700 font-semibold block">
                  {m.attendanceRatePct}% turnout
                </span>
              </div>
              <div className="bg-indigo-50/60 rounded-xl p-2.5">
                <span className="text-xs text-slate-600 block">Pot Need Signal</span>
                <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-xs font-extrabold border ${getPotUrgencyBadgeClasses(m.potUrgencyLevel)}`}>
                  <Flame size={11} />
                  {m.potUrgencyLevel}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Next auction:</strong> {m.predictionReason}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Need reading:</strong> {m.potUrgencySummary}
            </p>
          </div>
        </div>

        {/* Box 2: Bidding Character & Kai Iruppu Reserve Impact */}
        <div className="bg-white rounded-2xl border border-emerald-200/90 p-4 space-y-3 shadow-2xs flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                2. Bids &amp; Kai Iruppu Impact
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getCharacterBadgeClasses(m.characterTag)}`}>
                {m.characterTag}
              </span>
            </div>

            {/* Highlighted Kai Iruppu Reserve Impact Card */}
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                  Kai Iruppu Reserve Driven
                </span>
                <span className="text-xs font-extrabold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                  {m.kaiIruppuImpactPct}% share
                </span>
              </div>
              <div className="text-xl font-black text-emerald-900">
                +{formatCurrency(m.kaiIruppuImpactAmount)}
              </div>
              <p className="text-[11px] text-emerald-900/90 leading-snug">
                {m.kaiIruppuImpactSummary}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-amber-50/60 rounded-xl p-2 text-center">
                <span className="text-[11px] text-slate-600 block">Total Bids</span>
                <strong className="text-sm font-black text-slate-900">{m.totalBidsPlaced}</strong>
                <span className="text-[10px] text-amber-800 font-semibold block">{m.avgBidsPerRound}/round</span>
              </div>
              <div className="bg-amber-50/60 rounded-xl p-2 text-center">
                <span className="text-[11px] text-slate-600 block">Highest Bid</span>
                <strong className="text-xs font-black text-slate-900">
                  {m.highestBidAmount > 0 ? formatCurrency(m.highestBidAmount) : '—'}
                </strong>
                <span className="text-[10px] text-amber-800 font-semibold block">
                  {m.highestBidPct > 0 ? `${m.highestBidPct}%` : 'None'}
                </span>
              </div>
              <div className="bg-amber-50/60 rounded-xl p-2 text-center">
                <span className="text-[11px] text-slate-600 block">Avg Bid</span>
                <strong className="text-xs font-black text-slate-900">
                  {m.avgBidAmount > 0 ? formatCurrency(m.avgBidAmount) : '—'}
                </strong>
                <span className="text-[10px] text-amber-800 font-semibold block">
                  {m.avgBidPct > 0 ? `${m.avgBidPct}%` : 'None'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Style:</strong> {m.characterSummary}
            </p>
          </div>
        </div>

        {/* Box 3: Payment Health & Post-Win Discipline */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                3. Payment &amp; Post-Win Discipline
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPaymentStatusClasses(m.paymentHealth.status)}`}>
                {m.paymentHealth.status} ({m.paymentHealth.trustScore}/100)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-[11px] text-slate-500 block">On-Time</span>
                <strong className="text-sm font-black text-slate-900">
                  {m.paymentHealth.onTimeCount}/{m.paymentHealth.evaluatedMonthsCount || 0}
                </strong>
                <span className="text-[10px] text-slate-500 block">months</span>
              </div>
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-[11px] text-slate-500 block">Avg Delay</span>
                <strong className="text-sm font-black text-slate-900">
                  {m.paymentHealth.avgDelayDays}d
                </strong>
                <span className="text-[10px] text-slate-500 block">past due</span>
              </div>
              <div className={`rounded-xl p-2.5 border ${m.paymentHealth.totalPendingDue > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50/70 border-emerald-200/80'}`}>
                <span className="text-[11px] text-slate-600 block">Pending</span>
                <strong className={`text-xs sm:text-sm font-black ${m.paymentHealth.totalPendingDue > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatCurrency(m.paymentHealth.totalPendingDue)}
                </strong>
                <span className="text-[10px] text-slate-500 block">arrears</span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  Post-Win Discipline
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPostWinClasses(m.paymentHealth.postWinStatus)}`}>
                  {m.paymentHealth.postWinStatus}
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {m.paymentHealth.postWinSummary}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Group / Per-Ticket Breakdown */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Ticket &amp; Group History ({m.ticketBreakdowns.length} {m.ticketBreakdowns.length === 1 ? 'Ticket' : 'Tickets'})
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {m.ticketBreakdowns.map((tb) => (
            <div key={tb.groupMemberId} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-sm font-bold text-slate-900">{tb.groupName}</span>
                  <span className="ml-2 text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200/70">
                    Ticket #{tb.ticketNumber}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {tb.kaiIruppuImpactAmount > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      +{formatCurrency(tb.kaiIruppuImpactAmount)} Reserve
                    </span>
                  )}
                  {tb.hasWon ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <Trophy size={12} /> {tb.wonRound ? `Won M${tb.wonRound}` : 'Won'}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      Active Ticket
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                <span>Attended: <strong>{tb.attendedRounds}/{tb.eligibleRounds}</strong></span>
                <span>Bids: <strong>{tb.totalBidsPlaced}</strong></span>
                <span>High: <strong>{tb.highestBidAmount > 0 ? `${formatCurrency(tb.highestBidAmount)} (${tb.highestBidPct}%)` : '—'}</strong></span>
                <span>Avg: <strong>{tb.avgBidAmount > 0 ? `${formatCurrency(tb.avgBidAmount)} (${tb.avgBidPct}%)` : '—'}</strong></span>
              </div>

              {tb.roundHistory.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tb.roundHistory.map((r) => (
                    <span
                      key={r.month}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                        r.won
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : r.bidsCount > 0
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : r.attended
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {r.attended ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                      <span>
                        M{r.month}:{' '}
                        {r.won
                          ? `Won (${r.maxBidPct}%)`
                          : r.bidsCount > 0
                          ? `${r.bidsCount} bid${r.bidsCount > 1 ? 's' : ''} · ${r.maxBidPct}%`
                          : r.attended
                          ? 'Present'
                          : 'Absent'}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No concluded auctions yet in this group.</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* 1. Plain-Language Header & Clear Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Gavel className="w-5 h-5 text-indigo-600" />
              <span>Master Auction &amp; Member Intelligence</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Plain-English report connecting attendance, bidding character, Kai Iruppu reserve contribution, and payment discipline.
            </p>
          </div>

          {/* Group Selector */}
          <div className="w-full sm:w-64 shrink-0">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Filter by Chit Group
            </label>
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Chit Groups Combined</option>
              {chitGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search & Simple 1-Tap Filter Pills */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search member name, phone, or ticket #..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: 'All Members' },
                { id: 'reserve_drivers', label: 'Top Reserve Drivers' },
                { id: 'likely', label: 'Likely Next Auction' },
                { id: 'post_win_risk', label: 'Follow-Up / Post-Win Risk' },
                { id: 'quiet_or_rare', label: 'Silent / Rare' },
              ] as { id: QuickFilter; label: string }[]
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setQuickFilter(pill.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                  quickFilter === pill.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Four Clear KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-emerald-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 uppercase tracking-wider">
            <span>Reserve Driven</span>
            <Coins className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
            {formatCurrency(analytics.summary.totalGeneratedReserve)}
          </div>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {analytics.summary.topReserveContributorName
              ? `Top: ${analytics.summary.topReserveContributorName} (${formatCurrency(analytics.summary.topReserveContributorAmount)})`
              : 'Waiting for 1st auction'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Expected Next Time</span>
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">
            {analytics.summary.predictedLikelyCount}
            <span className="text-sm font-bold text-slate-500 ml-1">
              / {analytics.summary.activeEligibleSubscribersCount}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Avg turnout {analytics.summary.avgTurnoutPct}% ({analytics.summary.totalConcludedRounds} rounds)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Most Active Bidder</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-base sm:text-lg font-black text-slate-900 mt-2 truncate">
            {analytics.summary.mostActiveBidderName || 'No Bids Yet'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {analytics.summary.mostActiveBidderCount > 0
              ? `${analytics.summary.mostActiveBidderCount} bids · Avg win ${analytics.summary.avgWinningDiscountPct}%`
              : 'Waiting for 1st auction'}
          </p>
        </div>

        <div className={`bg-white rounded-2xl border p-4 shadow-2xs ${analytics.summary.postWinRiskCount > 0 ? 'border-rose-200' : 'border-slate-200/90'}`}>
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Follow-Up Alerts</span>
            {analytics.summary.postWinRiskCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            )}
          </div>
          <div className={`text-2xl font-black mt-2 ${analytics.summary.paymentFollowUpCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            {analytics.summary.paymentFollowUpCount}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {analytics.summary.postWinRiskCount > 0
              ? `${analytics.summary.postWinRiskCount} post-win delay alert${analytics.summary.postWinRiskCount === 1 ? '' : 's'}`
              : 'All winners paying cleanly'}
          </p>
        </div>
      </div>

      {/* 3. Laaba Seetu Forecast Banner (Plain English) */}
      {laabaForecasts.length > 0 && (
        <div className="bg-linear-to-r from-emerald-50/90 via-white to-indigo-50/70 rounded-2xl border border-emerald-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Laaba Seetu (₹0 Installment Month) Forecast</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Shows how close the Kai Iruppu Reserve is to funding a full prize pot without member installments.
              </p>
            </div>
          </div>

          <div className={`grid gap-3 ${laabaForecasts.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
            {laabaForecasts.map((lf) => (
              <div key={lf.groupId} className="bg-white rounded-xl border border-emerald-200/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">{lf.groupName}</span>
                  {lf.isReadyNow ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white">
                      Ready Now! (₹0 Due)
                    </span>
                  ) : lf.estimatedRoundsNeeded > 0 ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      ~{lf.estimatedRoundsNeeded} {lf.estimatedRoundsNeeded === 1 ? 'auction' : 'auctions'} left
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                      Needs Auction Data
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${Math.min(100, lf.progressPct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>
                    Pool: {formatCurrency(lf.currentPool)} / {formatCurrency(lf.totalValue)} ({lf.progressPct}%)
                  </span>
                  {!lf.isReadyNow && lf.remainingAmountNeeded > 0 && (
                    <span className="text-slate-500">
                      {formatCurrency(lf.remainingAmountNeeded)} more needed
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{lf.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Mobile Native Card List (md:hidden) — Senior-Friendly, Zero Horizontal Scroll */}
      <div className="md:hidden space-y-3.5">
        {filteredMembers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No members match this filter.
          </div>
        ) : (
          filteredMembers.map((m) => {
            const isExpanded = expandedMemberKey === m.key;
            return (
              <div
                key={m.key}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <div className="p-4 space-y-3">
                  {/* Member Title & Master Standing Badge */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-slate-900 leading-snug truncate">
                        {m.fullName}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {m.ticketCount} {m.ticketCount === 1 ? 'Ticket' : 'Tickets'}
                        {m.phoneNumber ? ` · ${m.phoneNumber}` : ''}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border shrink-0 ${getMasterStandingClasses(m.masterStanding)}`}>
                      {m.masterStanding}
                    </span>
                  </div>

                  {/* Quick Highlight Row: Kai Iruppu + Attendance + Payment */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">
                        Kai Iruppu Impact
                      </span>
                      <strong className="text-sm font-black text-emerald-900 block mt-0.5">
                        +{formatCurrency(m.kaiIruppuImpactAmount)}
                      </strong>
                      <span className="text-[11px] text-emerald-700 font-semibold">
                        {m.kaiIruppuImpactPct}% of reserve
                      </span>
                    </div>

                    <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 block">
                        Next Auction
                      </span>
                      <div className="mt-1 flex items-center gap-1 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPredictionBadgeClasses(m.predictionLabel)}`}>
                          {m.predictionLabel === 'Already Won' || m.predictionLabel === 'New'
                            ? m.predictionLabel
                            : `${m.predictionLabel} (${m.predictionScore}%)`}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-600 font-medium block mt-1">
                        Attended {m.attendedRounds}/{m.eligibleRounds} ({m.attendanceRatePct}%)
                      </span>
                    </div>
                  </div>

                  {/* Payment & Discipline Strip */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs">
                      <span className="text-slate-500">Payment Score: </span>
                      <strong className="text-slate-900">{m.paymentHealth.trustScore}/100</strong>
                      <span className="ml-1.5 font-semibold text-slate-700">({m.paymentHealth.status})</span>
                    </div>
                    {m.paymentHealth.postWinStatus !== 'Not Won Yet' && (
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPostWinClasses(m.paymentHealth.postWinStatus)}`}>
                        {m.paymentHealth.postWinStatus}
                      </span>
                    )}
                  </div>

                  {/* 1-Line Plain English Summary */}
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50/50 rounded-lg px-2.5 py-2 border border-slate-100">
                    {m.masterSummary}
                  </p>

                  {/* Expand Button */}
                  <button
                    type="button"
                    onClick={() => toggleExpand(m.key)}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>{isExpanded ? 'Hide 3-Box Master Report' : 'View Full 3-Box Master Report'}</span>
                    {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>

                {isExpanded && renderExpandedDetails(m)}
              </div>
            );
          })
        )}
      </div>

      {/* 5. Desktop Table (hidden md:block) — Clean 6-Column Layout */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-5 py-3.5">
                  <button type="button" onClick={() => handleSort('name')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                    <span>Subscriber &amp; Standing</span>
                    <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => handleSort('prediction')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                    <span>Attendance &amp; Need</span>
                    <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => handleSort('highestBidPct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                    <span>Bidding &amp; Character</span>
                    <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => handleSort('kaiImpact')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                    <span>Kai Iruppu Impact</span>
                    <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-4 py-3.5">
                  <button type="button" onClick={() => handleSort('trustScore')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                    <span>Payment &amp; Post-Win</span>
                    <ArrowUpDown size={12} />
                  </button>
                </th>
                <th className="px-4 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    No members match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => {
                  const isExpanded = expandedMemberKey === m.key;
                  return (
                    <React.Fragment key={m.key}>
                      <tr
                        onClick={() => toggleExpand(m.key)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-900">{m.fullName}</div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getMasterStandingClasses(m.masterStanding)}`}>
                              {m.masterStanding}
                            </span>
                            <span className="text-xs text-slate-500">
                              {m.ticketCount} {m.ticketCount === 1 ? 'Ticket' : 'Tickets'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getPredictionBadgeClasses(m.predictionLabel)}`}>
                              {m.predictionLabel === 'Already Won' || m.predictionLabel === 'New'
                                ? m.predictionLabel
                                : `${m.predictionLabel} (${m.predictionScore}%)`}
                            </span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPotUrgencyBadgeClasses(m.potUrgencyLevel)}`}>
                              Need: {m.potUrgencyLevel}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            {m.attendedRounds}/{m.eligibleRounds} attended ({m.attendanceRatePct}%)
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-bold text-slate-900">
                            {m.highestBidAmount > 0
                              ? `High ${formatCurrency(m.highestBidAmount)} (${m.highestBidPct}%)`
                              : 'No Bids Placed'}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getCharacterBadgeClasses(m.characterTag)}`}>
                              {m.characterTag}
                            </span>
                            <span className="text-xs text-slate-500">{m.totalBidsPlaced} bids</span>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-extrabold text-emerald-700 text-base">
                            +{formatCurrency(m.kaiIruppuImpactAmount)}
                          </div>
                          <div className="text-xs font-semibold text-emerald-600">
                            {m.kaiIruppuImpactPct}% of reserve
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${getPaymentStatusClasses(m.paymentHealth.status)}`}>
                              {m.paymentHealth.status} · {m.paymentHealth.trustScore}
                            </span>
                          </div>
                          <div className="mt-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getPostWinClasses(m.paymentHealth.postWinStatus)}`}>
                              {m.paymentHealth.postWinStatus}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600">
                            <span>{isExpanded ? 'Hide' : '3-Box Report'}</span>
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </span>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={6} className="p-0">
                            {renderExpandedDetails(m)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
