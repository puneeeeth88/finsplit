import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import Redis from "ioredis";

dotenv.config();
const app = express();
const PORT = process.env.FX_PORT || 4002;
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

app.use(cors());
app.use(express.json());

// Fallback static rates (relative to 1 USD) in case offline/rate-limited
const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.67,
  SGD: 1.34,
};

async function getRates(base: string): Promise<Record<string, number>> {
  const cacheKey = `fx:rates:${base}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  try {
    const response = await fetch(`https://open.er-api.com/v6/latest/${base}`);
    const data = await response.json();
    if (data && data.rates) {
      // Cache for 1 hour (3600 seconds)
      await redis.set(cacheKey, JSON.stringify(data.rates), "EX", 3600);
      return data.rates;
    }
  } catch (err) {
    console.warn("Live FX API unreachable, using fallback rates:", err);
  }

  return FALLBACK_RATES;
}

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "fx-worker" });
});

// Example: GET /rate?from=USD&to=INR
app.get("/rate", async (req: Request, res: Response) => {
  const from = String(req.query.from || "USD").toUpperCase();
  const to = String(req.query.to || "INR").toUpperCase();

  try {
    if (from === to) {
      res.json({ from, to, rate: 1, cached: true });
      return;
    }

    const rates = await getRates(from);
    const rate = rates[to];

    if (!rate) {
      res.status(404).json({ error: `Unsupported target currency: ${to}` });
      return;
    }

    res.json({ from, to, rate });
  } catch (err) {
    console.error("FX rate error:", err);
    res.status(500).json({ error: "Failed to fetch exchange rate" });
  }
});

app.listen(PORT, () => {
  console.log(`fx-worker running on http://localhost:${PORT}`);
});