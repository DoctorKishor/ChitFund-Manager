import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeAuctionAnalytics } from './auctionAnalytics.ts';
import { computeGroupReliabilityMetrics } from './reportReliability.ts';

describe('computeAuctionAnalytics', () => {
  it('computes participation, bid stats, Kai Iruppu reserve impact, pot urgency, and cross-linked payment master standing', () => {
    const groups = [
      { id: 'g1', name: 'Group A', total_value: 200000, duration_months: 10, current_month: 3, start_date: '2026-09-01' },
      { id: 'g2', name: 'Group B', total_value: 100000, duration_months: 10, current_month: 2, start_date: '2026-10-01' },
    ];

    const members = [
      {
        id: 'm1',
        profile_id: 'p-alice',
        group_id: 'g1',
        ticket_number: 1,
        has_won_regular: true,
        profiles: { id: 'p-alice', full_name: 'Alice', phone_number: '9999999991' },
      },
      {
        id: 'm2',
        profile_id: 'p-alice',
        group_id: 'g2',
        ticket_number: 4,
        has_won_regular: false,
        profiles: { id: 'p-alice', full_name: 'Alice', phone_number: '9999999991' },
      },
      {
        id: 'm3',
        profile_id: 'p-bob',
        group_id: 'g1',
        ticket_number: 2,
        has_won_regular: false,
        profiles: { id: 'p-bob', full_name: 'Bob', phone_number: '9999999992' },
      },
      {
        id: 'm4',
        profile_id: null,
        group_id: 'g1',
        ticket_number: 3,
        alias_name: 'Charlie Offline',
        has_won_regular: false,
        profiles: null,
      },
      {
        id: 'm5',
        profile_id: null,
        group_id: 'g1',
        ticket_number: 5,
        alias_name: 'Dave Offline',
        has_won_regular: false,
        profiles: null,
      },
    ];

    const auctionLogs = [
      {
        id: 'log-m0',
        group_id: 'g1',
        month: 0,
        winning_member_id: null,
        winning_discount: 0,
        bid_stream: [],
        created_at: '2026-09-01T10:00:00Z',
      },
      // M1 total discount = 30,000: Alice bids 20k (+20k push), Bob bids 30k (+10k win)
      {
        id: 'log-g1-m1',
        group_id: 'g1',
        month: 1,
        winning_member_id: 'm3',
        winning_bidder_id: 'p-bob',
        winning_discount: 30000,
        bid_stream: [
          { id: 'b1', memberId: 'm1', ticketNumber: 1, amount: 20000, timestamp: '19:05:00' },
          { id: 'b2', memberId: 'm3', ticketNumber: 2, amount: 30000, timestamp: '19:06:00' },
        ],
        created_at: '2026-10-10T13:30:00Z',
      },
      // M2 total discount = 50,000: Alice bids 40k & 50k (+50k win)
      {
        id: 'log-g1-m2',
        group_id: 'g1',
        month: 2,
        winning_member_id: 'm1',
        winning_bidder_id: 'p-alice',
        winning_discount: 50000,
        bid_stream: {
          bids: [
            { id: 'b3', memberId: 'm1', ticketNumber: 1, amount: 40000, timestamp: '19:04:00' },
            { id: 'b4', memberId: 'm1', ticketNumber: 1, amount: 50000, timestamp: '19:07:00' },
          ],
          attendingMemberIds: ['m1', 'm4'],
          attendingMembers: [
            { memberId: 'm1', ticketNumber: 1, attended: true },
            { memberId: 'm3', ticketNumber: 2, attended: false },
            { memberId: 'm4', ticketNumber: 3, attended: true },
            { memberId: 'm5', ticketNumber: 5, attended: false },
          ],
        },
        created_at: '2026-11-10T13:30:00Z',
      },
      // M3 total discount = 20,000: Charlie bids 20k (+20k win)
      {
        id: 'log-g1-m3',
        group_id: 'g1',
        month: 3,
        winning_member_id: 'm4',
        winning_bidder_id: null,
        winning_discount: 20000,
        bid_stream: {
          bids: [
            { id: 'b5', memberId: 'm4', ticketNumber: 3, amount: 20000, timestamp: '19:10:00' },
          ],
          attendingMemberIds: ['m4'],
        },
        created_at: '2026-12-10T13:30:00Z',
      },
      // Group B M1 total discount = 30,000: Alice bids 25k (+25k push), another slot wins 30k (+5k remaining)
      {
        id: 'log-g2-m1',
        group_id: 'g2',
        month: 1,
        winning_member_id: null,
        winning_discount: 30000,
        bid_stream: {
          bids: [
            { id: 'b6', memberId: 'm2', ticketNumber: 4, amount: 25000, timestamp: '19:05:00' },
          ],
          attendingMemberIds: ['m2'],
        },
        created_at: '2026-11-15T13:30:00Z',
      },
    ];

    const transactions = [
      // Alice paid on time for everything
      { id: 'tx1', group_id: 'g1', group_member_id: 'm1', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 20000, cycle_month: 0, created_at: '2026-09-05T10:00:00Z' },
      { id: 'tx2', group_id: 'g1', group_member_id: 'm1', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 20000, cycle_month: 1, created_at: '2026-10-08T10:00:00Z' },
      { id: 'tx3', group_id: 'g1', group_member_id: 'm1', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 20000, cycle_month: 2, created_at: '2026-11-08T10:00:00Z' },
      { id: 'tx4', group_id: 'g1', group_member_id: 'm1', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 20000, cycle_month: 3, created_at: '2026-12-08T10:00:00Z' },
      { id: 'tx5', group_id: 'g2', group_member_id: 'm2', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 10000, cycle_month: 0, created_at: '2026-10-05T10:00:00Z' },
      { id: 'tx6', group_id: 'g2', group_member_id: 'm2', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 10000, cycle_month: 1, created_at: '2026-11-05T10:00:00Z' },
      { id: 'tx7', group_id: 'g2', group_member_id: 'm2', profile_id: 'p-alice', type: 'collection', status: 'completed', amount: 10000, cycle_month: 2, created_at: '2026-12-05T10:00:00Z' },
    ];

    const reliabilityByMemberId = new Map();
    groups.forEach((g) => {
      const gm = members.filter((m) => m.group_id === g.id);
      computeGroupReliabilityMetrics({
        group: g,
        members: gm,
        transactions,
        auctionLogs,
        now: new Date('2026-12-13T10:00:00Z'),
      }).forEach((r) => reliabilityByMemberId.set(r.id, r));
    });

    const result = computeAuctionAnalytics({
      groups,
      members,
      auctionLogs,
      reliabilityByMemberId,
    });

    assert.equal(result.members.length, 4);

    const alice = result.members.find((m) => m.profileId === 'p-alice');
    assert.ok(alice, 'Alice profile should exist');
    assert.equal(alice.ticketCount, 2);
    assert.equal(alice.eligibleRounds, 3);
    assert.equal(alice.attendedRounds, 3);
    assert.equal(alice.biddingRounds, 3);
    assert.equal(alice.attendanceRatePct, 100);
    assert.equal(alice.totalBidsPlaced, 4);
    assert.equal(alice.avgBidsPerRound, 1.3);
    assert.equal(alice.highestBidAmount, 50000);
    assert.equal(alice.highestBidPct, 25);
    assert.equal(alice.avgBidAmount, 33750);
    assert.equal(alice.avgBidPct, 20);
    assert.equal(alice.winsCount, 1);
    assert.equal(alice.activeEligibleTicketsCount, 1);
    assert.equal(alice.predictionLabel, 'Likely');
    assert.equal(alice.predictionScore, 100);

    // Kai Iruppu Reserve Impact:
    // Group A: 20k push (M1) + 50k win (M2) = 70k; Group B: 25k push (M1) = 95k total impact out of 130k total discounts
    assert.equal(alice.kaiIruppuImpactAmount, 95000);
    assert.equal(alice.kaiIruppuWinContribution, 50000);
    assert.equal(alice.kaiIruppuPushContribution, 45000);
    assert.equal(alice.kaiIruppuImpactPct, 73.1);
    assert.ok(alice.kaiIruppuImpactSummary.includes('95,000'));

    // Pot Urgency: Alice's latest active ticket bid was 25% in Group B M1 -> High
    assert.equal(alice.potUrgencyLevel, 'High');

    // Cross-linked Payment Health & Master Standing
    assert.equal(alice.paymentHealth.status, 'Reliable');
    assert.equal(alice.paymentHealth.trustScore, 100);
    assert.equal(alice.masterStanding, 'Core Supporter');

    const charlie = result.members.find((m) => m.fullName === 'Charlie Offline');
    assert.ok(charlie);
    assert.equal(charlie.eligibleRounds, 3);
    assert.equal(charlie.attendedRounds, 2);
    assert.equal(charlie.biddingRounds, 1);
    assert.equal(charlie.totalBidsPlaced, 1);
    assert.equal(charlie.highestBidAmount, 20000);
    assert.equal(charlie.highestBidPct, 10);
    assert.equal(charlie.kaiIruppuImpactAmount, 20000);
    assert.equal(charlie.activeEligibleTicketsCount, 0);
    assert.equal(charlie.predictionLabel, 'Already Won');

    const dave = result.members.find((m) => m.fullName === 'Dave Offline');
    assert.ok(dave);
    assert.equal(dave.eligibleRounds, 3);
    assert.equal(dave.attendedRounds, 0);
    assert.equal(dave.totalBidsPlaced, 0);
    assert.equal(dave.kaiIruppuImpactAmount, 0);
    assert.equal(dave.characterTag, 'Rare Participant');
    assert.equal(dave.predictionLabel, 'Unlikely');
    assert.equal(dave.predictionScore, 0);
  });

  it('handles zero-round groups, zero total_value, and null bid_stream without NaN', () => {
    const result = computeAuctionAnalytics({
      groups: [{ id: 'g0', name: 'Zero Group', total_value: 0, current_month: 0 }],
      members: [
        {
          id: 'm0',
          profile_id: 'p-new',
          group_id: 'g0',
          ticket_number: 1,
          has_won_regular: false,
          profiles: { id: 'p-new', full_name: 'New Subscriber' },
        },
      ],
      auctionLogs: [{ id: 'l0', group_id: 'g0', month: 1, winning_discount: 0, bid_stream: null }],
    });

    assert.equal(result.members.length, 1);
    const sub = result.members[0];
    assert.equal(sub.highestBidPct, 0);
    assert.equal(sub.avgBidPct, 0);
    assert.equal(sub.attendanceRatePct, 0);
    assert.equal(sub.avgBidsPerRound, 0);
    assert.equal(Number.isNaN(sub.predictionScore), false);
    assert.equal(sub.characterTag, 'Rare Participant');
  });

  it('filters cleanly by selectedGroupId and handles groups with zero concluded rounds', () => {
    const result = computeAuctionAnalytics({
      groups: [
        { id: 'g1', name: 'Group A', total_value: 100000, current_month: 0 },
        { id: 'g2', name: 'Group B', total_value: 200000, current_month: 1 },
      ],
      members: [
        { id: 'm1', profile_id: 'p1', group_id: 'g1', ticket_number: 1, has_won_regular: false, profiles: { full_name: 'Priya' } },
        { id: 'm2', profile_id: 'p1', group_id: 'g2', ticket_number: 2, has_won_regular: false, profiles: { full_name: 'Priya' } },
      ],
      auctionLogs: [],
      selectedGroupId: 'g1',
    });

    assert.equal(result.members.length, 1);
    assert.equal(result.members[0].ticketCount, 1);
    assert.equal(result.members[0].characterTag, 'New / No Data');
    assert.equal(result.members[0].predictionLabel, 'New');
    assert.equal(result.members[0].predictionScore, 50);
  });
});
