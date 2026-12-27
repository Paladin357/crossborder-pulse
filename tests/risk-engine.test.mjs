import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLedger, computeFxSpreadPct, DEMO_TRANSACTIONS, parseCsvTransactions, scoreTransaction } from "../js/risk-engine.js";

test("high-risk unusual late-night scam transfer scores >= 60 with explainable reasons", () => {
  const res = scoreTransaction({
    id: "T1",
    date: "2026-12-27",
    description: "Urgent scholarship fee link",
    amount: 220,
    currency: "USD",
    category: "unknown_transfer",
    payeeIsNew: true,
    hourLocal: 2,
    fxAppliedRate: 80.5,
    isIncome: false,
  }, { medianExpenseInr: 3000, recent24hCount: 1 });
  assert.equal(res.tier, "high");
  assert.ok(res.score >= 60);
  assert.ok(res.reasons.length >= 2 && res.reasons.length <= 3);
});

test("FX spread detects excessive markup accurately", () => {
  const spread = computeFxSpreadPct("USD", 80.5); // vs 84.5 mid-market (~4.7%)
  assert.ok(spread > 4 && spread < 5.5);
  assert.equal(computeFxSpreadPct("INR", 1.0), 0);
});

test("analyzeLedger computes dual-currency balance, runway, and risk counts", () => {
  const report = analyzeLedger(DEMO_TRANSACTIONS, "XOF");
  assert.ok(report.balanceInr > 0);
  assert.ok(report.runwayDays > 0);
  assert.ok(report.highRiskCount >= 2);
  assert.ok(report.fxAlertCount >= 2);
});

test("parseCsvTransactions validates required columns and parses valid rows", () => {
  const bad = parseCsvTransactions("foo,bar\n1,2");
  assert.equal(bad.ok, false);
  const ok = parseCsvTransactions("date,description,amount,currency,payee_is_new,hour_local\n2026-12-27,Test coffee,120,INR,false,10");
  assert.equal(ok.ok, true);
  assert.equal(ok.items.length, 1);
  assert.equal(ok.items[0].currency, "INR");
});
