import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateGroupCollectionsToTickets,
  computeGroupReliabilityMetrics,
  computeLaabaSeetuForecast,
} from './reportReliability.ts';

describe('allocateGroupCollectionsToTickets', () => {
  it('strictly separates multi-ticket payments by group_member_id and splits untagged profile lump sums without double counting', () => {
    const members = [
      { id: 'gm1', profile_id: 'p1', ticket_number: 1, custom_installment: null },
      { id: 'gm2', profile_id: 'p1', ticket_number: 2, custom_installment: null },
    ];
    const txs = [
      // Explicit per-ticket payments
      { id: 't1', group_id: 'g1', group_member_id: 'gm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 5000, cycle_month: 0, created_at: '2026-10-05T10:00:00Z' },
      { id: 't2', group_id: 'g1', group_member_id: 'gm2', profile_id: 'p1', type: 'collection', status: 'completed', amount: 5000, cycle_month: 0, created_at: '2026-10-05T10:00:00Z' },
      // Untagged lump sum for Month 1 (10,000 across two 5k tickets)
      { id: 't3', group_id: 'g1', group_member_id: null, profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 1, notes: 'Month 1 batch', created_at: '2026-11-05T10:00:00Z' },
      // Cancelled transaction must be ignored
      { id: 't4', group_id: 'g1', group_member_id: 'gm1', profile_id: 'p1', type: 'collection', status: 'cancelled', amount: 5000, cycle_month: 2, created_at: '2026-12-05T10:00:00Z' },
    ];

    const byMember = allocateGroupCollectionsToTickets({
      members,
      transactions: txs,
      baseInstallment: 5000,
    });

    const gm1Txs = byMember.get('gm1') || [];
    const gm2Txs = byMember.get('gm2') || [];
    assert.equal(gm1Txs.reduce((s, t) => s + t.amount, 0), 10000);
    assert.equal(gm2Txs.reduce((s, t) => s + t.amount, 0), 10000);
    assert.equal(gm1Txs.some((t) => t.id === 't4'), false);
  });
});

describe('computeGroupReliabilityMetrics', () => {
  it('evaluates Month 0 properly without falsely penalizing Month 1 when current_month === 0, and treats Laaba Seetu months as 0 due', () => {
    const groupM0 = { id: 'g0', name: 'Launch Group', total_value: 100000, duration_months: 10, current_month: 0, start_date: '2026-12-01', kai_iruppu_pool: 0 };
    const members = [{ id: 'm1', profile_id: 'p1', ticket_number: 1, has_won_regular: false, profiles: { full_name: 'Raja' } }];
    const txsM0 = [
      { id: 'c0', group_id: 'g0', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 0, created_at: '2026-12-02T10:00:00Z' },
    ];

    const resM0 = computeGroupReliabilityMetrics({ group: groupM0, members, transactions: txsM0, auctionLogs: [] });
    assert.equal(resM0.length, 1);
    assert.equal(resM0[0].evaluatedMonthsCount, 1);
    assert.equal(resM0[0].unpaidCount, 0);
    assert.equal(resM0[0].score, 100);
    assert.equal(resM0[0].status, 'Reliable');

    // Now test Laaba Seetu in Month 2 with cycle_month used instead of notes
    const groupM2 = { id: 'g2', name: 'Laaba Group', total_value: 100000, duration_months: 10, current_month: 2, start_date: '2026-09-01', kai_iruppu_pool: 0 };
    const logsM2 = [
      { id: 'a1', group_id: 'g2', month: 1, is_laaba_seetu: false, winning_member_id: 'other', winning_discount: 20000, created_at: '2026-10-11T13:30:00Z' },
      { id: 'a2', group_id: 'g2', month: 2, is_laaba_seetu: true, winning_member_id: 'm1', winning_discount: 10000, created_at: '2026-11-15T13:30:00Z' },
    ];
    const txsM2 = [
      { id: 'c1', group_id: 'g2', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 0, notes: 'Launch', created_at: '2026-09-05T10:00:00Z' },
      { id: 'c2', group_id: 'g2', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 1, notes: 'Paid via UPI', created_at: '2026-10-10T10:00:00Z' },
      // M2 is Laaba Seetu -> ₹0 due -> no transaction needed!
    ];
    const resM2 = computeGroupReliabilityMetrics({ group: groupM2, members, transactions: txsM2, auctionLogs: logsM2 });
    assert.equal(resM2[0].unpaidCount, 0);
    assert.equal(resM2[0].onTimeCount, 3); // M0, M1, M2
    assert.equal(resM2[0].score, 100);
  });

  it('detects Post-Win Payment Discipline drop when a member delays or misses payments after winning', () => {
    const group = { id: 'g3', name: 'Group C', total_value: 100000, duration_months: 10, current_month: 3, start_date: '2026-08-01', kai_iruppu_pool: 0 };
    const members = [{ id: 'm1', profile_id: 'p1', ticket_number: 1, has_won_regular: true, profiles: { full_name: 'Kumar' } }];
    const logs = [
      { id: 'a1', group_id: 'g3', month: 1, is_laaba_seetu: false, winning_member_id: 'm1', winning_discount: 20000, created_at: '2026-09-13T13:30:00Z' },
      { id: 'a2', group_id: 'g3', month: 2, is_laaba_seetu: false, winning_member_id: 'other', winning_discount: 20000, created_at: '2026-10-11T13:30:00Z' },
      { id: 'a3', group_id: 'g3', month: 3, is_laaba_seetu: false, winning_member_id: 'other2', winning_discount: 20000, created_at: '2026-11-15T13:30:00Z' },
    ];
    const txs = [
      // Pre-win M0 & M1: paid on time
      { id: 't0', group_id: 'g3', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 0, created_at: '2026-08-05T10:00:00Z' },
      { id: 't1', group_id: 'g3', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 1, created_at: '2026-09-10T10:00:00Z' },
      // Post-win M2: paid 20 days late; M3: unpaid!
      { id: 't2', group_id: 'g3', group_member_id: 'm1', profile_id: 'p1', type: 'collection', status: 'completed', amount: 10000, cycle_month: 2, created_at: '2026-10-31T10:00:00Z' },
    ];

    const res = computeGroupReliabilityMetrics({ group, members, transactions: txs, auctionLogs: logs });
    assert.equal(res[0].postWinDiscipline.status, 'Post-Win Default Risk');
    assert.equal(res[0].postWinDiscipline.wonMonth, 1);
    assert.equal(res[0].postWinDiscipline.postWinUnpaidCount, 1);
  });
});

describe('computeLaabaSeetuForecast', () => {
  it('estimates auctions remaining until next Laaba Seetu month from average winning discount', () => {
    const forecast = computeLaabaSeetuForecast({
      totalValue: 200000,
      currentPool: 80000,
      concludedDiscounts: [25000, 35000, 30000], // avg = 30,000 -> need 120,000 -> 4 rounds
    });
    assert.equal(forecast.isReadyNow, false);
    assert.equal(forecast.avgDiscountPerRound, 30000);
    assert.equal(forecast.remainingAmountNeeded, 120000);
    assert.equal(forecast.estimatedRoundsNeeded, 4);
  });
});
