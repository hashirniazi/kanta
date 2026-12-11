export const COMMODITIES = [
  "N/A",
  "Weigh-Only",
  "Rebar / Steel",
  "Precast Concrete Pillars",
  "Crushed Stone",
  "Sand",
  "Cement (Bags)",
];

export const WEIGHT_PRESETS = [
  { label: "6,400 kg", val: 6400 },
  { label: "12,100 kg (Drift)", val: 12100 },
  { label: "28,450 kg", val: 28450 },
];

export const RECEIPT_STATUS_BADGE = {
  RECORDED_KHATA: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  OPEN_FIRST_WEIGH: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  CASH_PAID: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  PENDING_REVIEW: "bg-red-500/15 text-red-300 border-red-500/35",
  REJECTED: "bg-slate-700/40 text-slate-400 border-slate-600/40",
  PAIRED_CLOSED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
};

export function calcCreditPct(party) {
  if (!party || !(party.credit_limit_pkr > 0)) return 0;
  return Math.min(100, Math.round((party.balance_pkr / party.credit_limit_pkr) * 100));
}
