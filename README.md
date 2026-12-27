# CrossBorderPulse

Explainable AI fraud-risk scoring & multi-currency (`XOF / USD / EUR ↔ INR`) budget copilot prototype for **Finance Next Hackathon 2026** (Proton Solutions).

## Features
- Zero-credential browser dashboard: pre-loaded labeled synthetic student corridor dataset + local CSV upload.
- Explainable additive fraud-risk scoring (0–100, Low / Medium / High) with top-3 SHAP-style factor breakdowns.
- Dual-currency balance, FX markup detector (> 2.5% vs reference mid-market), 30-day runway projection.
- Pre-transfer risk simulator, 3-second safety guardrail checklist, EN/FR toggle, printable Dispute PDF (`Export Dispute PDF`).
- Reproducible Python PSO-XGBoost training pipeline (`ml/train_xgboost_pso.py`) for public anonymized datasets (PaySim / Credit Card Fraud).

## Test & Run
```bash
node --test "tests/*.test.mjs"
python ml/train_xgboost_pso.py --csv data/transactions.csv --target isFraud
```

MIT License · Pawel Assavedo (LPU)
