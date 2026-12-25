import { z } from "zod";

export const LedgerSplitSchema = z.object({
  userId: z.string().uuid(),
  // Amount in minor units (paise/cents): positive = paid/owed to user, negative = owes
  amountBaseMinor: z.number().int(),
});

export const CreateExpenseSchema = z.object({
  groupId: z.string().uuid(),
  description: z.string().min(1).max(200),
  totalAmountMinor: z.number().int().positive(),
  currency: z.string().length(3).toUpperCase(),
  exchangeRateUsed: z.number().positive().default(1),
  createdBy: z.string().uuid(),
  splits: z.array(LedgerSplitSchema).min(2),
}).refine(
  (data) => data.splits.reduce((sum, s) => sum + s.amountBaseMinor, 0) === 0,
  { message: "Double-entry invariant violated: sum of splits must equal 0" }
);

export type CreateExpenseInput = z.infer<typeof CreateExpenseSchema>;

export interface SimplifiedTransfer {
  fromUserId: string;
  toUserId: string;
  amountBaseMinor: number;
}