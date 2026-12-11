import React, { useEffect, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import { calcCreditPct } from "../constants";
import AccountDetailView from "../components/AccountDetailView";
import AddAccountModal from "../components/AddAccountModal";
import WhatsAppModal from "../components/WhatsAppModal";

export default function AccountsPage({
  kantaId,
  partiesData,
  events,
  settings,
  lang,
  t,
  onRefresh,
}) {
  const parties = partiesData?.parties || [];
  const kpis = partiesData?.kpis || {};
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [waParty, setWaParty] = useState(null);

  useEffect(() => {
    if (selectedId && !parties.some((p) => p.party_id === selectedId)) {
      setSelectedId(null);
    }
  }, [parties, selectedId]);

  useEffect(() => {
    setSelectedId(null);
  }, [kantaId]);

  const filtered = parties.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const platesStr = (p.vehicles || []).map((v) => v.display_plate).join(" ");
    return `${p.name} ${p.phone} ${platesStr}`.toLowerCase().includes(q);
  });

  const activeParty = selectedId ? parties.find((p) => p.party_id === selectedId) || null : null;
  const partyEvents = activeParty
    ? events.filter((e) => e.party_id === activeParty.party_id && e.payment_type === "KHATA")
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-white">{t.khata.heading}</h2>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow"
        >
          <Plus className="w-4 h-4" />
          {t.khata.addBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: t.khata.partiesCount, val: kpis.party_count ?? parties.length },
          { label: t.khata.fleetCount, val: `${kpis.trusted_vehicle_count ?? 0} / ${kpis.vehicle_count ?? 0}` },
          { label: t.khata.totalDue, val: `PKR ${Number(kpis.total_balance_pkr || 0).toLocaleString()}` },
        ].map((k, idx) => (
          <div key={idx} className="bg-[#111720] border border-[#233042] rounded-xl p-3">
            <div className="text-[11px] text-slate-400">{k.label}</div>
            <div dir="ltr" className="text-lg font-mono font-bold text-white mt-0.5 tabular-nums">
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {!activeParty ? (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute top-2.5 start-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.khata.search}
              className="w-full bg-[#111720] border border-[#233042] rounded-xl ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <p className="text-xs text-slate-400">{t.khata.emptySelect}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((p) => {
              const pct = calcCreditPct(p);
              return (
                <button
                  key={p.party_id}
                  onClick={() => setSelectedId(p.party_id)}
                  className="text-start bg-[#111720] hover:bg-[#161e2a] border border-[#233042] hover:border-amber-500/45 rounded-2xl p-4 space-y-3 transition group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-white truncate">{p.name}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5" dir="ltr">
                        {p.phone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span dir="ltr" className="font-mono text-sm font-bold text-amber-300">
                        PKR {Number(p.balance_pkr || 0).toLocaleString()}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition" />
                    </div>
                  </div>

                  <div className="h-1.5 rounded-full bg-[#090d12] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(p.vehicles || []).map((v) => (
                      <span
                        key={v.plate_key}
                        dir="ltr"
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono border ${
                          v.trusted
                            ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                            : "bg-slate-800 text-slate-400 border-slate-700"
                        }`}
                      >
                        {v.display_plate}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <AccountDetailView
          key={activeParty.party_id}
          kantaId={kantaId}
          activeParty={activeParty}
          partyEvents={partyEvents}
          settings={settings}
          t={t}
          onBack={() => setSelectedId(null)}
          onOpenWhatsApp={() => setWaParty(activeParty)}
          onRefresh={onRefresh}
        />
      )}

      {showAddModal && (
        <AddAccountModal
          rates={settings?.rates}
          kantaId={kantaId}
          t={t}
          onClose={() => setShowAddModal(false)}
          onCreated={(p) => {
            setShowAddModal(false);
            setSelectedId(p.party_id);
            onRefresh();
          }}
        />
      )}

      {waParty && (
        <WhatsAppModal
          kantaId={kantaId}
          party={waParty}
          initialLang={lang}
          onClose={() => setWaParty(null)}
          onConfirmed={() => {
            setWaParty(null);
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
