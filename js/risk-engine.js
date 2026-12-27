// Pure explainable fraud-risk, FX markup, CSV parsing, and runway logic.
// Zero DOM side effects — shared by browser UI and Node tests.

export const MID_MARKET_RATES_TO_INR = {
  INR: 1.0,
  USD: 84.5,
  EUR: 91.2,
  XOF: 0.139, // 1 XOF ~ 0.139 INR (pegged to EUR: 1 EUR = 655.957 XOF)
};

export const DEMO_TRANSACTIONS = [
  { id: "TX-101", date: "2026-12-01", description: "Semester Remittance (Family)", amount: 650000, currency: "XOF", category: "remittance_in", payeeIsNew: false, hourLocal: 14, fxAppliedRate: 0.138, isIncome: true },
  { id: "TX-102", date: "2026-12-03", description: "Hostel Mess & Groceries", amount: 4200, currency: "INR", category: "food", payeeIsNew: false, hourLocal: 19, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-103", date: "2026-12-05", description: "University Library & Lab Fee", amount: 3500, currency: "INR", category: "education", payeeIsNew: false, hourLocal: 11, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-104", date: "2026-12-08", description: "Metro Card & Campus Auto", amount: 1150, currency: "INR", category: "transport", payeeIsNew: false, hourLocal: 9, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-105", date: "2026-12-12", description: "FX Desk Cashout — EUR Wallet", amount: 180, currency: "EUR", category: "fx_exchange", payeeIsNew: true, hourLocal: 20, fxAppliedRate: 86.2, isIncome: false },
  { id: "TX-106", date: "2026-12-16", description: "Mobile Data & Fiber Plan", amount: 899, currency: "INR", category: "utilities", payeeIsNew: false, hourLocal: 16, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-107", date: "2026-12-19", description: "Urgent Scholarship Fee Link", amount: 210, currency: "USD", category: "unknown_transfer", payeeIsNew: true, hourLocal: 2, fxAppliedRate: 81.1, isIncome: false },
  { id: "TX-108", date: "2026-12-22", description: "Local Pharmacy & Essentials", amount: 1450, currency: "INR", category: "health", payeeIsNew: false, hourLocal: 17, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-109", date: "2026-12-24", description: "Off-Campus Rent Split", amount: 12000, currency: "INR", category: "housing", payeeIsNew: false, hourLocal: 13, fxAppliedRate: 1.0, isIncome: false },
  { id: "TX-110", date: "2026-12-26", description: "Unverified Crypto P2P Merchant", amount: 295, currency: "USD", category: "unknown_transfer", payeeIsNew: true, hourLocal: 3, fxAppliedRate: 80.5, isIncome: false },
];

export function toInr(amount, currency, appliedRate = null) {
  const cur = String(currency || "INR").toUpperCase();
  const base = appliedRate && appliedRate > 0 ? Number(appliedRate) : (MID_MARKET_RATES_TO_INR[cur] ?? 1);
  return Math.round(Number(amount || 0) * base * 100) / 100;
}

export function fromInr(amountInr, targetCurrency) {
  const cur = String(targetCurrency || "XOF").toUpperCase();
  const rate = MID_MARKET_RATES_TO_INR[cur] ?? 1;
  return Math.round((Number(amountInr || 0) / rate) * 100) / 100;
}

export function computeFxSpreadPct(currency, appliedRate) {
  const cur = String(currency || "INR").toUpperCase();
  if (cur === "INR" || !appliedRate || appliedRate <= 0) return 0;
  const mid = MID_MARKET_RATES_TO_INR[cur];
  if (!mid) return 0;
  return Math.round(((mid - appliedRate) / mid) * 1000) / 10; // positive = markup lost vs mid-market
}

export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Computes an explainable 0-100 risk score with additive SHAP-style reason weights.
 * Country/currency identity itself is NEVER used as a punitive fraud factor.
 */
export function scoreTransaction(tx, context = {}) {
  if (tx.isIncome) {
    return { score: 4, tier: "low", fxSpreadPct: 0, amountInr: toInr(tx.amount, tx.currency, tx.fxAppliedRate), reasons: [{ label: "Verified recurring inflow", points: 4 }] };
  }
  const amountInr = toInr(tx.amount, tx.currency, tx.fxAppliedRate);
  const baselineMedian = Math.max(500, context.medianExpenseInr || 3500);
  const ratio = amountInr / baselineMedian;
  const fxSpreadPct = computeFxSpreadPct(tx.currency, tx.fxAppliedRate);
  const reasons = [];
  let raw = 0;

  if (ratio >= 4) {
    raw += 30;
    reasons.push({ label: `Amount ${ratio.toFixed(1)}× above rolling median (₹${Math.round(baselineMedian).toLocaleString()})`, points: 30 });
  } else if (ratio >= 2.2) {
    raw += 16;
    reasons.push({ label: `Elevated amount (${ratio.toFixed(1)}× median spend)`, points: 16 });
  }

  if (tx.payeeIsNew) {
    raw += 22;
    reasons.push({ label: "First-time / unverified beneficiary", points: 22 });
  }

  const h = Number(tx.hourLocal);
  if (Number.isFinite(h) && (h >= 0 && h <= 5)) {
    raw += 20;
    reasons.push({ label: `Unusual transfer hour (${String(h).padStart(2, "0")}:00 local)`, points: 20 });
  } else if (Number.isFinite(h) && (h === 23 || h === 22)) {
    raw += 8;
    reasons.push({ label: `Late-night transfer (${h}:00 local)`, points: 8 });
  }

  const desc = String(tx.description || "").toLowerCase();
  const cat = String(tx.category || "").toLowerCase();
  if (cat === "unknown_transfer" || /urgent|crypto|p2p|scholarship fee|verify kyc|refund link/.test(desc)) {
    raw += 24;
    reasons.push({ label: "High-risk category / scam-pattern keyword", points: 24 });
  }

  if (fxSpreadPct >= 2.5) {
    raw += 14;
    reasons.push({ label: `High FX markup (${fxSpreadPct.toFixed(1)}% worse than mid-market)`, points: 14 });
  }

  const recentCount = Number(context.recent24hCount || 0);
  if (recentCount >= 4) {
    raw += 15;
    reasons.push({ label: `Velocity spike (${recentCount} transfers in 24h)`, points: 15 });
  }

  if (!reasons.length) {
    reasons.push({ label: "Normal behavioral pattern", points: 6 });
    raw = 6;
  }

  const score = Math.min(100, Math.max(0, Math.round(raw)));
  const tier = score >= 60 ? "high" : score >= 30 ? "medium" : "low";
  reasons.sort((a, b) => b.points - a.points);
  return { score, tier, fxSpreadPct, amountInr, reasons: reasons.slice(0, 3) };
}

export function analyzeLedger(transactions, homeCurrency = "XOF") {
  const expenses = transactions.filter((t) => !t.isIncome);
  const med = median(expenses.map((t) => toInr(t.amount, t.currency, t.fxAppliedRate)));
  const dateCounts = {};
  for (const t of expenses) dateCounts[t.date] = (dateCounts[t.date] || 0) + 1;

  const scored = transactions.map((tx) => {
    const res = scoreTransaction(tx, {
      medianExpenseInr: med,
      recent24hCount: dateCounts[tx.date] || 1,
    });
    return {
      ...tx,
      ...res,
      homeAmount: fromInr(res.amountInr, homeCurrency),
    };
  });

  const totalInInr = scored.filter((t) => t.isIncome).reduce((s, t) => s + t.amountInr, 0);
  const totalOutInr = scored.filter((t) => !t.isIncome).reduce((s, t) => s + t.amountInr, 0);
  const balanceInr = Math.round((totalInInr - totalOutInr) * 100) / 100;
  const dailyBurnInr = Math.round((totalOutInr / 26) * 100) / 100;
  const runwayDays = dailyBurnInr > 0 && balanceInr > 0 ? Math.floor(balanceInr / dailyBurnInr) : 0;
  const fxAlerts = scored.filter((t) => t.fxSpreadPct >= 2.5);
  const highRiskCount = scored.filter((t) => t.tier === "high").length;

  return {
    homeCurrency,
    medianExpenseInr: Math.round(med),
    totalInInr: Math.round(totalInInr),
    totalOutInr: Math.round(totalOutInr),
    balanceInr: Math.round(balanceInr),
    balanceHome: Math.round(fromInr(balanceInr, homeCurrency)),
    dailyBurnInr: Math.round(dailyBurnInr),
    runwayDays,
    highRiskCount,
    fxAlertCount: fxAlerts.length,
    items: scored,
  };
}

export function parseCsvTransactions(csvText) {
  const lines = String(csvText || "").trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { ok: false, reason: "CSV must include a header row and at least one transaction row." };
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const need = ["date", "description", "amount", "currency"];
  for (const col of need) {
    if (!headers.includes(col)) return { ok: false, reason: `Missing required CSV column: "${col}".` };
  }
  const idx = (name) => headers.indexOf(name);
  const items = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const amount = Number(cols[idx("amount")]);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    items.push({
      id: `CSV-${i}`,
      date: cols[idx("date")] || "2026-12-27",
      description: cols[idx("description")] || "Imported transfer",
      amount,
      currency: (cols[idx("currency")] || "INR").toUpperCase(),
      category: idx("category") >= 0 ? cols[idx("category")] || "general" : "general",
      payeeIsNew: idx("payee_is_new") >= 0 ? /^(true|1|yes)$/i.test(cols[idx("payee_is_new")]) : false,
      hourLocal: idx("hour_local") >= 0 ? Number(cols[idx("hour_local")]) : 14,
      fxAppliedRate: idx("fx_applied_rate") >= 0 ? Number(cols[idx("fx_applied_rate")]) || null : null,
      isIncome: idx("is_income") >= 0 ? /^(true|1|yes)$/i.test(cols[idx("is_income")]) : false,
    });
  }
  if (!items.length) return { ok: false, reason: "No valid positive transaction rows found in CSV." };
  return { ok: true, items };
}
