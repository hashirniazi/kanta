import React, { useState } from "react";
import { ArrowLeft, Banknote, MessageCircle, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../api";
import { calcCreditPct } from "../constants";

export default function AccountDetailView({
  kantaId,
  activeParty,
  partyEvents,
  settings,
  t,
  onBack,
  onOpenWhatsApp,
  onRefresh,
}) {
  const [detailTab, setDetailTab] = useState("vehicles");
  const [payAmt, setPayAmt] = useState("");
  const [payNote, setPayNote] = useState("");
  const [showPayBox, setShowPayBox] = useState(false);

  const [newPlate, setNewPlate] = useState("");
  const [newVType, setNewVType] = useState("");
  const [newTare, setNewTare] = useState("");
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [actionErr, setActionErr] = useState("");

  const pct = calcCreditPct(activeParty);

  const handleToggleTrusted = async (v) => {
    await api.updateVehicle(kantaId, v.plate_key, { trusted: !v.trusted });
    onRefresh();
  };

  const handleDeleteVehicle = async (v) => {
    await api.deleteVehicle(kantaId, v.plate_key);
    onRefresh();
  };

  const handleAddInlineVehicle = async (e) => {
    e.preventDefault();
    setActionErr("");
    try {
      await api.addVehicle(kantaId, activeParty.party_id, {
        plate: newPlate,
        vehicle_type: newVType,
        baseline_tare_kg: Number(newTare || 0),
        trusted: true,
      });
      setNewPlate("");
      setNewVType("");
      setNewTare("");
      setShowAddVehicle(false);
      onRefresh();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payAmt) return;
    setActionErr("");
    try {
      await api.postPayment(kantaId, activeParty.party_id, {
        amount_pkr: Number(payAmt),
        note: payNote,
      });
      setPayAmt("");
      setPayNote("");
      setShowPayBox(false);
      onRefresh();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  return (
    <div className="bg-[#111720] border border-[#233042] rounded-2xl p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-medium mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.khata.backToList}
          </button>
          <h3 className="text-lg font-bold text-white">{activeParty.name}</h3>
          <div className="text-xs text-slate-400 font-mono" dir="ltr">
            {activeParty.phone}
            {activeParty.notes ? ` · ${activeParty.notes}` : ""}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowPayBox((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-xs font-semibold text-slate-100"
          >
            <Banknote className="w-3.5 h-3.5 text-amber-400" />
            {t.khata.payBtn}
          </button>
          <button
            onClick={onOpenWhatsApp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
          >
            <MessageCircle className="w-4 h-4" />
            {t.khata.whatsappBtn}
          </button>
        </div>
      </div>

      <div className="bg-[#090d12] border border-[#233042] rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">{t.khata.creditUsed}</span>
          <span dir="ltr" className="font-mono font-bold text-white">
            PKR {Number(activeParty.balance_pkr || 0).toLocaleString()} /{" "}
            {Number(activeParty.credit_limit_pkr || 0).toLocaleString()} ({pct}%)
          </span>
        </div>
        <div className="h-2 rounded-full bg-[#1b2432] overflow-hidden">
          <div
            className={`h-full rounded-full ${
              pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {actionErr && <div className="text-xs text-red-400">{actionErr}</div>}

      {showPayBox && (
        <form
          onSubmit={handlePaySubmit}
          className="bg-[#090d12] border border-amber-500/35 rounded-xl p-3 flex flex-wrap gap-2 items-center"
        >
          <input
            type="number"
            min={1}
            required
            value={payAmt}
            onChange={(e) => setPayAmt(e.target.value)}
            placeholder="Amount PKR"
            dir="ltr"
            className="bg-[#111720] border border-[#233042] rounded-lg px-3 py-1.5 text-xs font-mono text-white w-36"
          />
          <input
            value={payNote}
            onChange={(e) => setPayNote(e.target.value)}
            placeholder="Payment reference / cash note"
            className="flex-1 min-w-[180px] bg-[#111720] border border-[#233042] rounded-lg px-3 py-1.5 text-xs text-white"
          />
          <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs">
            Save Payment
          </button>
        </form>
      )}

      <div className="flex items-center justify-between border-b border-[#233042] pb-2">
        <div className="flex gap-2">
          <button
            onClick={() => setDetailTab("vehicles")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              detailTab === "vehicles"
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {t.khata.vehiclesTitle} ({(activeParty.vehicles || []).length})
          </button>
          <button
            onClick={() => setDetailTab("history")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              detailTab === "history"
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {t.khata.weighsTitle} ({partyEvents.length})
          </button>
        </div>

        {detailTab === "vehicles" && (
          <button
            onClick={() => setShowAddVehicle((s) => !s)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b2432] border border-[#2d3c52] text-xs text-slate-200 hover:bg-[#233042]"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.khata.addVehicleBtn}
          </button>
        )}
      </div>

      {detailTab === "vehicles" ? (
        <div className="space-y-3">
          {showAddVehicle && (
            <form
              onSubmit={handleAddInlineVehicle}
              className="bg-[#090d12] border border-[#233042] rounded-xl p-3 flex flex-wrap gap-2 items-end"
            >
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Plate #</label>
                <input
                  required
                  value={newPlate}
                  onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                  placeholder="ICT-550"
                  dir="ltr"
                  className="bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white w-36"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Vehicle Type</label>
                <select
                  value={newVType}
                  onChange={(e) => setNewVType(e.target.value)}
                  className="bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">N/A</option>
                  {Object.entries(settings?.rates || {}).map(([k, r]) => (
                    <option key={k} value={k}>
                      {r.label_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{t.khata.defaultTare}</label>
                <input
                  type="number"
                  min={0}
                  value={newTare}
                  onChange={(e) => setNewTare(e.target.value)}
                  placeholder="6400"
                  dir="ltr"
                  className="bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white w-28"
                />
              </div>
              <button
                type="submit"
                disabled={!newPlate.trim() || !newVType}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:bg-slate-700 disabled:text-slate-400 disabled:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t.khata.addBtn}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(activeParty.vehicles || []).map((v) => (
              <div
                key={v.plate_key}
                className="bg-[#090d12] border border-[#233042] rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div dir="ltr" className="font-mono font-bold text-sm text-white">
                    {v.display_plate}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {settings?.rates?.[v.vehicle_type]?.label_en || v.vehicle_type} ·{" "}
                    <span dir="ltr" className="font-mono">
                      Tare {Number(v.baseline_tare_kg || 0).toLocaleString()} kg
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggleTrusted(v)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
                      v.trusted
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {v.trusted ? t.khata.trustedBadge : t.khata.manualBadge}
                  </button>
                  <button
                    onClick={() => handleDeleteVehicle(v)}
                    title="Remove vehicle"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto bg-[#090d12] border border-[#233042] rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-[#233042]">
                <tr>
                  <th className="py-2 px-3">{t.parchi.ticket}</th>
                  <th className="py-2 px-3">Plate</th>
                  <th className="py-2 px-3">Weight</th>
                  <th className="py-2 px-3">Fee</th>
                  <th className="py-2 px-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b2432]">
                {partyEvents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      No account-billed weigh events yet.
                    </td>
                  </tr>
                )}
                {partyEvents.map((ev) => (
                  <tr key={ev.ticket_id}>
                    <td className="py-2 px-3 font-mono text-amber-300" dir="ltr">{ev.ticket_id}</td>
                    <td className="py-2 px-3 font-mono text-white" dir="ltr">{ev.display_plate}</td>
                    <td className="py-2 px-3 font-mono" dir="ltr">
                      {Number(ev.net_kg || ev.gross_kg || 0).toLocaleString()} kg
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-emerald-300" dir="ltr">
                      PKR {Number(ev.fee_pkr || 0).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-400" dir="ltr">{ev.timestamp_pkt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeParty.payments?.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">{t.khata.paymentsTitle}</div>
              <div className="space-y-1">
                {activeParty.payments.map((pay) => (
                  <div
                    key={pay.payment_id}
                    className="bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-300">{pay.note || pay.payment_id}</span>
                    <span dir="ltr" className="font-mono font-bold text-emerald-300">
                      PKR {Number(pay.amount_pkr || 0).toLocaleString()} · {String(pay.timestamp_pkt || "").slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
