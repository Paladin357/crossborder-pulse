# CrossBorderPulse — SPEC

**Finance Next Hackathon 2026 (Proton Solutions)** — Round 2/3 Prototype & Grand Finale App.

## Goal
An explainable AI fraud-risk scoring & multi-currency (`XOF / USD / EUR ↔ INR`) budget copilot built for international students and cross-border remittances.

## Architecture (Zero-Credential Privacy by Design)
1. **Browser App (`index.html`, `styles.css`, `js/risk-engine.js`, `js/app.js`)**:
   - Instant client-side execution (no bank login, no UPI PIN, no card CVV).
   - **Pre-loaded labeled synthetic student dataset** (`XOF ↔ INR`, `USD ↔ INR`, `EUR ↔ INR`) + **CSV uploader** (`date,description,amount,currency,category,payee_is_new,hour_local,fx_applied_rate`).
   - **Explainable Risk Scorer (0–100, Low / Medium / High)** returning **top-3 contributing factor breakdowns** (amount vs rolling median, velocity spike, unusual hour, new payee, category mismatch, FX markup > 2.5%).
   - **Dual-Currency Ledger & 30-Day Runway Forecaster** (home vs INR side-by-side + excessive FX fee flagging).
   - **3-Second Pre-Transfer Safety Checklist** + **One-click printable Dispute Evidence Summary** (`window.print()`).
   - **EN / FR language toggle**, WCAG AA contrast, responsive layout, zero idle spinners.
2. **Reproducible ML Pipeline (`ml/train_xgboost_pso.py`)**:
   - Clean scikit-learn / XGBoost + lightweight PSO hyperparameter search + SHAP export script (trains on public anonymized CSV like PaySim / Credit Card Fraud and prints honest ROC-AUC, PR-AUC, Recall, Confusion Matrix).
3. **Verification**:
   - `node --test "tests/*.test.mjs"` (risk scoring, FX spread math, CSV parser, runway forecast).
   - `python -m py_compile ml/train_xgboost_pso.py` (if Python installed).
   - Deploy to public GitHub Pages (`https://paladin357.github.io/crossborder-pulse/`) + browser visual QA.
