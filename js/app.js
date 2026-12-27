import { DEMO_TRANSACTIONS, analyzeLedger, parseCsvTransactions, scoreTransaction, toInr, fromInr, median } from "./risk-engine.js";

const i18n = {
  en: {
    eyebrow: "Finance Next Hackathon 2026 · Privacy-First Prototype",
    heroTitle: "Explainable fraud risk & dual-currency clarity for cross-border students.",
    heroLead: "Runs 100% in your browser with zero bank logins, UPI PINs, or card numbers. Pre-loaded with a synthetic XOF/EUR/USD ↔ INR demo dataset—upload your own CSV or simulate a pending transfer before sending money.",
    demoNotice: "Prototype notice: Live scoring uses an interpretable additive risk model mirroring the reproducible PSO-XGBoost Python pipeline in ml/train_xgboost_pso.py. Demo transactions are synthetic.",
    kpiBalance: "Net Balance",
    kpiRunway: "Projected Runway",
    kpiHighRisk: "High-Risk Alerts",
    kpiExplained: "100% explained",
    kpiFxAlerts: "FX Markup > 2.5%",
    kpiMidMarket: "vs reference mid-market",
    simTitle: "Pre-Transfer Risk Simulator",
    simTag: "Instant check",
    lblDesc: "Description",
    lblAmount: "Amount",
    lblCurrency: "Currency",
    lblHour: "Local Hour (0–23)",
    lblFx: "Applied INR Rate (opt.)",
    lblNewPayee: "New / unverified beneficiary",
    btnScore: "Score & Add to Ledger",
    safeTitle: "3-Second Safety Guardrail & CSV",
    btnReset: "Reset Demo",
    chk1: "Verified beneficiary domain or official college portal directly (not via SMS/WhatsApp link).",
    chk2: "Confirmed FX markup is under 2.5% compared to mid-market rate.",
    chk3: "Never sharing UPI PIN, OTP, CVV, or banking password.",
    csvTitle: "Import your own CSV ledger",
    csvHint: "Required columns: date,description,amount,currency",
    ledgerTitle: "Explainable Transaction Risk Feed",
    thTx: "Transaction",
    thAmount: "Amount (Dual FX)",
    thScore: "Risk Score",
    thDrivers: "Top Contributing Drivers (SHAP-style)",
    printBtn: "Export Dispute PDF",
  },
  fr: {
    eyebrow: "Finance Next Hackathon 2026 · Prototype axé confidentialité",
    heroTitle: "Scoring de fraude explicable & suivi multi-devises pour étudiants internationaux.",
    heroLead: "Fonctionne 100 % dans votre navigateur sans connexion bancaire, PIN UPI ni numéro de carte. Chargé avec des données synthétiques XOF/EUR/USD ↔ INR — importez votre CSV ou simulez un virement avant l'envoi.",
    demoNotice: "Note prototype : le scoring en direct utilise un modèle additif explicable reflétant le pipeline Python PSO-XGBoost dans ml/train_xgboost_pso.py. Les transactions de démo sont synthétiques.",
    kpiBalance: "Solde Net",
    kpiRunway: "Autonomie Estimée",
    kpiHighRisk: "Alertes Risque Élevé",
    kpiExplained: "100 % expliquées",
    kpiFxAlerts: "Marge Change > 2,5 %",
    kpiMidMarket: "vs taux moyen de référence",
    simTitle: "Simulateur Pré-Virement",
    simTag: "Analyse directe",
    lblDesc: "Libellé",
    lblAmount: "Montant",
    lblCurrency: "Devise",
    lblHour: "Heure locale (0–23)",
    lblFx: "Taux INR appliqué (opt.)",
    lblNewPayee: "Nouveau bénéficiaire non vérifié",
    btnScore: "Analyser & Ajouter",
    safeTitle: "Vérification 3 secondes & CSV",
    btnReset: "Réinitialiser Démo",
    chk1: "Domaine ou portail officiel vérifié directement (pas via lien SMS/WhatsApp).",
    chk2: "Marge de change confirmée sous 2,5 % par rapport au taux moyen.",
    chk3: "Aucun partage de PIN UPI, OTP, CVV ou mot de passe bancaire.",
    csvTitle: "Importer votre propre fichier CSV",
    csvHint: "Colonnes requises : date,description,amount,currency",
    ledgerTitle: "Journal de Risque Explicable",
    thTx: "Transaction",
    thAmount: "Montant (Double devise)",
    thScore: "Score",
    thDrivers: "Facteurs principaux (style SHAP)",
    printBtn: "Exporter PDF Litige",
  },
};

let lang = "en";
let homeCurrency = "XOF";
let tierFilter = "all";
let transactions = [...DEMO_TRANSACTIONS];

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

function applyLang() {
  const dict = i18n[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.getAttribute("data-i18n");
    if (dict[k]) el.textContent = dict[k];
  });
  document.getElementById("lang-toggle").textContent = lang === "en" ? "FR" : "EN";
}

function render() {
  const report = analyzeLedger(transactions, homeCurrency);
  document.getElementById("kpi-balance-inr").textContent = `₹${report.balanceInr.toLocaleString()}`;
  document.getElementById("kpi-balance-home").textContent = `${report.balanceHome.toLocaleString()} ${report.homeCurrency}`;
  document.getElementById("kpi-runway").textContent = `${report.runwayDays} ${lang === "fr" ? "jours" : "days"}`;
  document.getElementById("kpi-burn").textContent = `₹${report.dailyBurnInr.toLocaleString()} / ${lang === "fr" ? "jour" : "day"}`;
  document.getElementById("kpi-high-risk").textContent = String(report.highRiskCount);
  document.getElementById("kpi-fx-alerts").textContent = String(report.fxAlertCount);

  const visible = report.items
    .filter((t) => tierFilter === "all" || t.tier === tierFilter)
    .sort((a, b) => b.score - a.score);

  const tbody = document.getElementById("ledger-body");
  if (!visible.length) {
    tbody.innerHTML = `<tr><td colspan="4" style="color:var(--muted);text-align:center;">No transactions in this risk tier.</td></tr>`;
  } else {
    tbody.innerHTML = visible.map((t) => {
      const barCls = t.tier === "high" ? "tier-high-bar" : t.tier === "medium" ? "tier-med-bar" : "";
      const fxLine = t.fxSpreadPct >= 2.5 ? ` · FX -${t.fxSpreadPct.toFixed(1)}%` : "";
      return `
        <tr>
          <td>
            <span class="tx-title">${esc(t.description)}</span>
            <span class="tx-sub">${esc(t.id)} · ${esc(t.date)} · ${String(t.hourLocal).padStart(2, "0")}:00${esc(fxLine)}</span>
          </td>
          <td>
            <span class="tx-title">${t.isIncome ? "+" : "-"}₹${Math.round(t.amountInr).toLocaleString()}</span>
            <span class="tx-sub">${t.amount.toLocaleString()} ${esc(t.currency)} ≈ ${Math.round(t.homeAmount).toLocaleString()} ${esc(homeCurrency)}</span>
          </td>
          <td><span class="score-pill tier-${t.tier}">${t.score}/100 · ${t.tier.toUpperCase()}</span></td>
          <td>
            <div class="drivers">
              ${t.reasons.map((r) => `
                <div class="driver ${barCls}">
                  <span>+${r.points} pts — ${esc(r.label)}</span>
                  <div class="driver-bar"><i style="width:${Math.min(100, r.points * 3)}%"></i></div>
                </div>
              `).join("")}
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }
  updateSimPreview();
}

function getSimTx() {
  const amount = Number(document.getElementById("sim-amount").value) || 0;
  const currency = document.getElementById("sim-currency").value;
  const fxVal = Number(document.getElementById("sim-fx").value);
  return {
    id: `SIM-${transactions.length + 1}`,
    date: new Date().toISOString().slice(0, 10),
    description: document.getElementById("sim-desc").value.trim() || "Simulated transfer",
    amount,
    currency,
    category: "general",
    payeeIsNew: document.getElementById("sim-new-payee").checked,
    hourLocal: Number(document.getElementById("sim-hour").value) || 0,
    fxAppliedRate: fxVal > 0 ? fxVal : null,
    isIncome: false,
  };
}

function updateSimPreview() {
  const tx = getSimTx();
  const med = median(transactions.filter((t) => !t.isIncome).map((t) => toInr(t.amount, t.currency, t.fxAppliedRate)));
  const res = scoreTransaction(tx, { medianExpenseInr: med, recent24hCount: 1 });
  const box = document.getElementById("sim-preview");
  box.innerHTML = `
    <strong>Preview:</strong> <span class="score-pill tier-${res.tier}">${res.score}/100 · ${res.tier.toUpperCase()}</span>
    &nbsp;·&nbsp; ₹${Math.round(res.amountInr).toLocaleString()} (≈ ${Math.round(fromInr(res.amountInr, homeCurrency)).toLocaleString()} ${esc(homeCurrency)})<br />
    <span class="tx-sub">${res.reasons.map((r) => `+${r.points} ${esc(r.label)}`).join(" | ")}</span>
  `;
}

document.getElementById("home-currency").addEventListener("change", (e) => {
  homeCurrency = e.target.value;
  render();
});
document.getElementById("lang-toggle").addEventListener("click", () => {
  lang = lang === "en" ? "fr" : "en";
  applyLang();
  render();
});
document.getElementById("print-btn").addEventListener("click", () => window.print());
document.getElementById("reset-demo-btn").addEventListener("click", () => {
  transactions = [...DEMO_TRANSACTIONS];
  document.getElementById("csv-status").textContent = "";
  render();
});
document.querySelectorAll("[data-tier]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-tier]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    tierFilter = btn.dataset.tier;
    render();
  });
});
["sim-desc", "sim-amount", "sim-currency", "sim-hour", "sim-fx", "sim-new-payee"].forEach((id) => {
  document.getElementById(id).addEventListener("input", updateSimPreview);
  document.getElementById(id).addEventListener("change", updateSimPreview);
});
document.getElementById("sim-form").addEventListener("submit", (e) => {
  e.preventDefault();
  transactions = [getSimTx(), ...transactions];
  render();
});
document.getElementById("csv-input").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const parsed = parseCsvTransactions(text);
  const status = document.getElementById("csv-status");
  if (!parsed.ok) {
    status.textContent = parsed.reason;
    return;
  }
  transactions = parsed.items;
  status.textContent = `Loaded ${parsed.items.length} transactions locally (nothing uploaded to any server).`;
  render();
});

applyLang();
render();
