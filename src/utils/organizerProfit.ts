import { supabase } from '@/utils/supabase/client';

export interface ProfitGroupInput {
  id: string;
  name: string;
  totalValue?: number;
  total_value?: number;
  duration?: number;
  duration_months?: number;
  currentMonth?: number;
  current_month?: number;
}

export interface GroupProfitSummary {
  groupId: string;
  groupName: string;
  earnedProfit: number;
  withdrawnProfit: number;
  remainingProfit: number;
}

export interface OrganizerProfitSummary {
  byGroupId: Record<string, GroupProfitSummary>;
  totalEarned: number;
  totalWithdrawn: number;
  totalRemaining: number;
}

const isFalseAutomatedMonth0Entry = (t: any): boolean => {
  const notes = (t.notes || '') as string;
  return (
    t.type === 'organizer_profit' &&
    (notes.includes('[Organizer Profit] Month 0 Launch — Full chit value') ||
      notes.includes('Month 0 Launch — Full chit value') ||
      (notes.includes('[Organizer Profit] Month 0 Launch') && Number(t.cycle_month) === 0))
  );
};

export function computeOrganizerProfitSummary(
  groups: ProfitGroupInput[],
  transactions: any[]
): OrganizerProfitSummary {
  const byGroupId: Record<string, GroupProfitSummary> = {};
  let totalEarned = 0;
  let totalWithdrawn = 0;
  let totalRemaining = 0;

  const validTxs = (transactions || []).filter(
    (t) => (t.status || 'completed') === 'completed' && !isFalseAutomatedMonth0Entry(t)
  );

  for (const g of groups || []) {
    const gId = g.id;
    const gNameLower = (g.name || '').toLowerCase();

    // 1. Month 0 collections realized as Organizer Profit
    const earnedProfit = validTxs
      .filter((t) => {
        if (t.group_id !== gId) return false;
        if (t.type !== 'collection') return false;
        const n = (t.notes || '').toLowerCase();
        return (
          Number(t.cycle_month) === 0 ||
          ((t.cycle_month === null || t.cycle_month === undefined) &&
            (n.includes('month 0') || n.includes('launch')))
        );
      })
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    // 2. Organizer profit already withdrawn for this group
    const withdrawnProfit = validTxs
      .filter((t) => {
        const n = (t.notes || '').toLowerCase();
        const isProfitPayout =
          t.type === 'organizer_profit' ||
          t.type === 'commission' ||
          n.includes('[organizer profit payout]');
        if (!isProfitPayout) return false;
        if (t.group_id === gId) return true;
        if (!t.group_id && gNameLower && n.includes(`"${gNameLower}"`)) return true;
        return false;
      })
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const remainingProfit = Math.max(0, earnedProfit - withdrawnProfit);

    byGroupId[gId] = {
      groupId: gId,
      groupName: g.name,
      earnedProfit,
      withdrawnProfit,
      remainingProfit,
    };

    totalEarned += earnedProfit;
    totalWithdrawn += withdrawnProfit;
    totalRemaining += remainingProfit;
  }

  return {
    byGroupId,
    totalEarned,
    totalWithdrawn,
    totalRemaining,
  };
}

export async function fetchOrganizerProfitSummary(
  groups: ProfitGroupInput[]
): Promise<OrganizerProfitSummary> {
  if (!groups || groups.length === 0) {
    return { byGroupId: {}, totalEarned: 0, totalWithdrawn: 0, totalRemaining: 0 };
  }

  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, group_id, amount, type, cycle_month, notes, status')
      .eq('status', 'completed')
      .or(
        'type.eq.organizer_profit,type.eq.commission,cycle_month.eq.0,notes.ilike.%Organizer Profit Payout%,notes.ilike.%Month 0%'
      );

    if (error) {
      console.warn('Error fetching organizer profit summary:', error.message);
      return computeOrganizerProfitSummary(groups, []);
    }

    return computeOrganizerProfitSummary(groups, data || []);
  } catch (err) {
    console.warn('Exception fetching organizer profit summary:', err);
    return computeOrganizerProfitSummary(groups, []);
  }
}
