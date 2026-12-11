import React, { useEffect, useState } from "react";
import {
  Plus,
  MessageCircle,
  Banknote,
  Truck,
  Trash2,
  X,
  Search,
  Copy,
  Check,
  ShieldCheck,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import { api } from "../api";

function AddPartyModal({ rates, kantaId, t, onClose, onCreated }) {
  const rateKeys = Object.keys(rates || {});
  const defaultType = rateKeys[0] || "bedford_6w";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("92300");
  const [creditLimit, setCreditLimit] = useState(50000);
  const [notes, setNotes] = useState("");
  const [vehicles, setVehicles] = useState([
    { plate: "", vehicle_type: defaultType, baseline_tare_kg: "", trusted: true },
  ]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const addRow = () =>
    setVehicles((prev) => [
      ...prev,
      { plate: "", vehicle_type: defaultType, baseline_tare_kg: "", trusted: true },
    ]);

  const removeRow = (idx) => {
    if (vehicles.length <= 1) return;
    setVehicles((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateRow = (idx, field, val) => {
    setVehicles((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const cleanVehicles = vehicles
        .filter((v) => v.plate.trim().length > 0)
        .map((v) => ({
          plate: v.plate.trim().toUpperCase(),
          vehicle_type: v.vehicle_type,
          baseline_tare_kg: Number(v.baseline_tare_kg || 0),
          trusted: Boolean(v.trusted),
        }));
      const created = await api.createParty(kantaId, {
        name: name.trim(),
        phone: phone.trim(),
        credit_limit_pkr: Number(creditLimit || 0),
        notes: notes.trim(),
        vehicles: cleanVehicles,
      });
      onCreated(created);
    } catch (e2) {
      setErr(e2.message || "Could not create party");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="bg-[#111720] border border-[#233042] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Add Business Account & Fleet</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Business / Owner Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Margalla Steel Supply (Demo)"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Credit Limit (PKR)</label>
            <input
              type="number"
              min={0}
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">WhatsApp Number</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923000000199"
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Notes (Optional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Night-shift steel & stone contractor"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Inline Vehicles List */}
        <div className="bg-[#090d12] border border-[#233042] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              {t.khata.vehiclesTitle}
            </span>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-xs text-slate-200"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.khata.addVehicleBtn}
            </button>
          </div>

          <div className="grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-slate-500 px-0.5">
            <div className="col-span-4">Plate #</div>
            <div className="col-span-4">Vehicle Type</div>
            <div className="col-span-2">{t.khata.defaultTare}</div>
            <div className="col-span-2 text-right">24h Auto</div>
          </div>

          {vehicles.map((v, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                value={v.plate}
                onChange={(e) => updateRow(idx, "plate", e.target.value.toUpperCase())}
                placeholder="ICT-902"
                dir="ltr"
                className="col-span-4 bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
              />
              <select
                value={v.vehicle_type}
                onChange={(e) => updateRow(idx, "vehicle_type", e.target.value)}
                className="col-span-4 bg-[#111720] border border-[#233042] rounded-lg px-2 py-1.5 text-xs text-white"
              >
                {Object.entries(rates || {}).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r.label_en}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={v.baseline_tare_kg}
                onChange={(e) => updateRow(idx, "baseline_tare_kg", e.target.value)}
                placeholder="e.g. 6400"
                dir="ltr"
                className="col-span-2 bg-[#111720] border border-[#233042] rounded-lg px-2 py-1.5 text-xs font-mono text-white"
              />
              <div className="col-span-2 flex items-center justify-end gap-1.5">
                <input
                  type="checkbox"
                  checked={v.trusted}
                  onChange={(e) => updateRow(idx, "trusted", e.target.checked)}
                  className="accent-emerald-500"
                />
                {vehicles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="p-1 text-slate-500 hover:text-red-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {err && <div className="text-xs text-red-400">{err}</div>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#1b2432] text-xs text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            {busy ? "Saving..." : "Save Account & Vehicles"}
          </button>
        </div>
      </form>
    </div>
  );
}

function WhatsAppModal({ kantaId, party, initialLang, onClose, onConfirmed }) {
  const [msgLang, setMsgLang] = useState(initialLang || "roman");
  const [message, setMessage] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .whatsappPreview(kantaId, party.party_id, msgLang)
      .then((res) => {
        setMessage(res.message);
        setPhoneDigits(res.phone_digits);
      })
      .finally(() => setLoading(false));
  }, [kantaId, party.party_id, msgLang]);

  const builtWaUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;

  const handleConfirm = async () => {
    await api.whatsappConfirm(kantaId, party.party_id, {
      lang: msgLang,
      message,
      wa_url: builtWaUrl,
    });
    window.open(builtWaUrl, "_blank", "noopener,noreferrer");
    onConfirmed();
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[#111720] border border-[#233042] rounded-2xl max-w-xl w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            Review WhatsApp Statement (HITL)
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            To: <span className="text-white font-semibold">{party.name}</span>{" "}
            <span className="font-mono" dir="ltr">({party.phone})</span>
          </span>
          <div className="inline-flex bg-[#090d12] border border-[#233042] rounded-lg p-0.5" dir="ltr">
            {[
              { id: "roman", label: "Roman" },
              { id: "ur", label: "اردو" },
              { id: "en", label: "EN" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setMsgLang(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs ${
                  msgLang === opt.id ? "bg-emerald-500 text-slate-950 font-semibold" : "text-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={11}
          value={loading ? "Loading statement..." : message}
          onChange={(e) => setMessage(e.target.value)}
          dir={msgLang === "ur" ? "rtl" : "ltr"}
          className="w-full bg-[#090d12] border border-[#233042] rounded-xl p-3 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs text-slate-200"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy Message"}
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-2 rounded-xl bg-[#1b2432] text-xs text-slate-300">
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Confirm & Open WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function KhataPage({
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
  const [detailTab, setDetailTab] = useState("vehicles"); // vehicles | history
  const [showAddModal, setShowAddModal] = useState(false);
  const [waParty, setWaParty] = useState(null);

  const [payAmt, setPayAmt] = useState("");
  const [payNote, setPayNote] = useState("");
  const [showPayBox, setShowPayBox] = useState(false);

  const [newPlate, setNewPlate] = useState("");
  const [newVType, setNewVType] = useState("bedford_6w");
  const [newTare, setNewTare] = useState("");
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [actionErr, setActionErr] = useState("");

  // Reset selection only if active party disappeared (e.g., kanta switch or deletion)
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
    if (!activeParty) return;
    setActionErr("");
    try {
      await api.addVehicle(kantaId, activeParty.party_id, {
        plate: newPlate,
        vehicle_type: newVType,
        baseline_tare_kg: Number(newTare || 0),
        trusted: true,
      });
      setNewPlate("");
      setNewTare("");
      setShowAddVehicle(false);
      onRefresh();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!activeParty || !payAmt) return;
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

  const calcUtil = (p) =>
    p && p.credit_limit_pkr > 0
      ? Math.min(100, Math.round((p.balance_pkr / p.credit_limit_pkr) * 100))
      : 0;

  return (
    <div className="space-y-4">
      {/* Header + Single Add Button */}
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

      {/* 3 Calm Summary KPIs */}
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

      {/* Landing Grid View (when no party selected) OR Focused Party Detail View */}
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
              const pct = calcUtil(p);
              return (
                <button
                  key={p.party_id}
                  onClick={() => {
                    setSelectedId(p.party_id);
                    setDetailTab("vehicles");
                    setShowPayBox(false);
                    setShowAddVehicle(false);
                  }}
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
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <button
                onClick={() => setSelectedId(null)}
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
                onClick={() => setWaParty(activeParty)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
              >
                <MessageCircle className="w-4 h-4" />
                {t.khata.whatsappBtn}
              </button>
            </div>
          </div>

          {/* Slim Balance Bar */}
          <div className="bg-[#090d12] border border-[#233042] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">{t.khata.creditUsed}</span>
              <span dir="ltr" className="font-mono font-bold text-white">
                PKR {Number(activeParty.balance_pkr || 0).toLocaleString()} /{" "}
                {Number(activeParty.credit_limit_pkr || 0).toLocaleString()} ({calcUtil(activeParty)}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#1b2432] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  calcUtil(activeParty) >= 90
                    ? "bg-red-500"
                    : calcUtil(activeParty) >= 70
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${calcUtil(activeParty)}%` }}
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
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Save Payment
              </button>
            </form>
          )}

          {/* Sub-tabs inside party detail: Vehicles | Weigh History */}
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
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs"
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
      )}

      {showAddModal && (
        <AddPartyModal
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
