export interface Balance {
  userId: string;
  netMinor: number; // positive = creditor (is owed), negative = debtor (owes)
}

export interface SimplifiedTransfer {
  fromUserId: string;
  toUserId: string;
  amountBaseMinor: number;
}

/**
 * Greedy min-cash-flow algorithm to minimize the number of settlement transfers.
 */
export function simplifyDebts(balances: Balance[]): SimplifiedTransfer[] {
  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ userId: b.userId, amount: Math.abs(b.netMinor) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ userId: b.userId, amount: b.netMinor }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = Math.min(debtor.amount, creditor.amount);

    if (settleAmount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountBaseMinor: settleAmount,
      });
    }

    debtor.amount -= settleAmount;
    creditor.amount -= settleAmount;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}