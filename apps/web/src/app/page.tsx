"use client";

import { useState, useEffect } from "react";
import { ArrowRightLeft, PlusCircle, RefreshCw, ShieldCheck, Wallet } from "lucide-react";

const LEDGER_URL = process.env.NEXT_PUBLIC_LEDGER_URL || "http://localhost:4001";
const FX_URL = process.env.NEXT_PUBLIC_FX_URL || "http://localhost:4002";

interface Transfer {
  fromUserId: string;
  toUserId: string;
  amountBaseMinor: number;
}

interface Balance {
  userId: string;
  netMinor: number;
}

export default function FinSplitDashboard() {
  const [groupId, setGroupId] = useState("11111111-1111-1111-1111-111111111111");
  const [balances, setBalances] = useState<Balance[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [fxFrom, setFxFrom] = useState("USD");
  const [fxTo, setFxTo] = useState("INR");
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  async function fetchFxRate() {
    try {
      const res = await fetch(`${FX_URL}/rate?from=${fxFrom}&to=${fxTo}`);
      const data = await res.json();
      if (data.rate) setFxRate(data.rate);
    } catch {
      setStatus("FX Worker unreachable on port 4002");
    }
  }

  async function fetchSettlements() {
    setLoading(true);
    setStatus("");
    try {
      const res = await fetch(`${LEDGER_URL}/groups/${groupId}/settlements`);
      const data = await res.json();
      setBalances(data.balances || []);
      setTransfers(data.simplifiedTransfers || []);
    } catch {
      setStatus("Ledger Service unreachable on port 4001");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchFxRate();
  }, [fxFrom, fxTo]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-2 text-emerald-400">
              <Wallet className="w-7 h-7" />
              <h1 className="text-3xl font-bold tracking-tight text-white">FinSplit</h1>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Multi-currency double-entry ledger &amp; debt simplification engine
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            ACID Double-Entry • Idempotent API
          </div>
        </header>

        {/* Live FX Converter Card */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Live Exchange Rate (Redis Cached)</h2>
              <p className="text-slate-400 text-sm">Powered by fx-worker</p>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={fxFrom}
                onChange={(e) => setFxFrom(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="INR">INR</option>
                <option value="SGD">SGD</option>
              </select>
              <ArrowRightLeft className="w-4 h-4 text-slate-500" />
              <select
                value={fxTo}
                onChange={(e) => setFxTo(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="AED">AED</option>
              </select>
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-2 rounded-lg font-mono text-sm">
                1 {fxFrom} = {fxRate ? fxRate.toFixed(4) : "..."} {fxTo}
              </div>
            </div>
          </div>
        </section>

        {/* Group Settlement Lookup */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              placeholder="Enter Group UUID"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={fetchSettlements}
              disabled={loading}
              className="flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2 rounded-lg text-sm transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Load Settlements
            </button>
          </div>

          {status && <p className="text-amber-400 text-sm">{status}</p>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* Balances */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Net Member Balances</h3>
              {balances.length === 0 ? (
                <p className="text-xs text-slate-500">No ledger entries yet for this group.</p>
              ) : (
                <ul className="space-y-2">
                  {balances.map((b) => (
                    <li key={b.userId} className="flex justify-between text-sm font-mono">
                      <span className="text-slate-400 truncate max-w-[180px]">{b.userId}</span>
                      <span className={b.netMinor >= 0 ? "text-emerald-400" : "text-rose-400"}>
                        {b.netMinor >= 0 ? "+" : ""}
                        {(b.netMinor / 100).toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Simplified Transfers */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-emerald-400" />
                Simplified Settlement Plan
              </h3>
              {transfers.length === 0 ? (
                <p className="text-xs text-slate-500">All settled up (0 transfers required).</p>
              ) : (
                <ul className="space-y-2">
                  {transfers.map((t, idx) => (
                    <li key={idx} className="text-xs font-mono bg-slate-900 p-2.5 rounded border border-slate-800">
                      <span className="text-rose-400">{t.fromUserId.slice(0, 8)}</span>
                      <span className="text-slate-500"> pays </span>
                      <span className="text-emerald-400">{t.toUserId.slice(0, 8)}</span>
                      <span className="float-right text-white font-semibold">
                        {(t.amountBaseMinor / 100).toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}