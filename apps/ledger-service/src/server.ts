import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { PrismaClient, EntryType } from "@prisma/client";
import { z } from "zod";
import { simplifyDebts } from "./debtSimplifier";

dotenv.config();
const app = express();
const prisma = new PrismaClient();
const PORT = process.env.LEDGER_PORT || 4001;

app.use(cors());
app.use(express.json());

const CreateExpenseSchema = z.object({
  groupId: z.string().uuid(),
  description: z.string().min(1).max(200),
  totalAmountMinor: z.number().int().positive(),
  currency: z.string().length(3).toUpperCase(),
  exchangeRateUsed: z.number().positive().default(1),
  createdBy: z.string().uuid(),
  splits: z.array(
    z.object({
      userId: z.string().uuid(),
      amountBaseMinor: z.number().int(),
    })
  ).min(2),
}).refine(
  (data) => data.splits.reduce((sum, s) => sum + s.amountBaseMinor, 0) === 0,
  { message: "Double-entry invariant violated: sum of splits must equal 0" }
);

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "ledger-service" });
});

// Create a double-entry expense with idempotency protection
app.post("/expenses", async (req: Request, res: Response) => {
  const idempotencyKey = req.header("Idempotency-Key");
  if (!idempotencyKey) {
    res.status(400).json({ error: "Missing Idempotency-Key header" });
    return;
  }

  const parsed = CreateExpenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    // 1. Check idempotency key first
    const existing = await prisma.transaction.findUnique({
      where: { idempotencyKey },
      include: { entries: true },
    });

    if (existing) {
      res.status(200).json({ idempotentReplay: true, transaction: existing });
      return;
    }

    const { groupId, description, totalAmountMinor, currency, exchangeRateUsed, createdBy, splits } = parsed.data;

    // 2. Atomic double-entry write inside a single PostgreSQL transaction
    const transaction = await prisma.$transaction(async (tx) => {
      return tx.transaction.create({
        data: {
          groupId,
          description,
          totalAmountMinor,
          currency,
          exchangeRateUsed,
          idempotencyKey,
          createdBy,
          entries: {
            create: splits.map((s) => ({
              userId: s.userId,
              amountBaseMinor: s.amountBaseMinor,
              type: s.amountBaseMinor >= 0 ? EntryType.CREDIT : EntryType.DEBIT,
            })),
          },
        },
        include: { entries: true },
      });
    });

    res.status(201).json({ idempotentReplay: false, transaction });
  } catch (err) {
    console.error("Failed to create expense:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get group balances and simplified settlement plan
app.get("/groups/:groupId/settlements", async (req: Request, res: Response) => {
  const { groupId } = req.params;

  try {
    const entries = await prisma.ledgerEntry.findMany({
      where: { transaction: { groupId } },
      select: { userId: true, amountBaseMinor: true },
    });

    const netMap = new Map<string, number>();
    for (const entry of entries) {
      netMap.set(entry.userId, (netMap.get(entry.userId) || 0) + entry.amountBaseMinor);
    }

    const balances = Array.from(netMap.entries()).map(([userId, netMinor]) => ({
      userId,
      netMinor,
    }));

    const simplifiedTransfers = simplifyDebts(balances);
    res.json({ groupId, balances, simplifiedTransfers });
  } catch (err) {
    console.error("Failed to calculate settlements:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.listen(PORT, () => {
  console.log(`ledger-service running on http://localhost:${PORT}`);
});