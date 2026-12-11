import React, { useEffect, useState } from "react";
import { ShieldCheck, AlertTriangle, Check, Banknote, X } from "lucide-react";
import { api } from "../api";
import PlateOverlayImage from "../components/PlateOverlayImage";

function ReviewCard({ ev, parties, rates, kantaId, lang, t, onResolved }) {
  const [plate, setPlate] = useState(ev.display_plate === "UNREADABLE" ? "" : ev.display_plate);
  const [partyId, setPartyId] = useState(ev.party_id || "");
  const [vtype, setVtype] = useState(ev.vehicle_type || "");
  const [saveTrusted, setSaveTrusted] = useState(Boolean(ev.party_id));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setPlate(ev.display_plate === "UNREADABLE" ? "" : ev.display_plate);
    setPartyId(ev.party_id || "");
    setVtype(ev.vehicle_type || "");
    setSaveTrusted(Boolean(ev.party_id));
  }, [ev.ticket_id]);

  const canBillAccount = Boolean(partyId && vtype);
  const canMarkCash = Boolean(vtype);

  const act = async (action) => {
    setErr("");
    setBusy(true);
    try {
      await api.resolveWeighEvent(kantaId, ev.ticket_id, {
        action,
        display_plate: plate || undefined,
        party_id: partyId || null,
        vehicle_type: vtype || undefined,
        add_vehicle_as_trusted: Boolean(partyId && saveTrusted),
        review_note: note,
      });
      onResolved();
    } catch (e) {
      setErr(e.message || "Failed to resolve");
    } finally {
      setBusy(false);
    }
  };

  const flagMsg = (f) => (lang === "ur" ? f.message_ur : lang === "roman" ? f.message_roman : f.message_en);

  return (
    <div className="bg-[#111720] border border-red-500/35 rounded-2xl p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400" dir="ltr">
          <span className="text-amber-300 font-bold">{ev.ticket_id}</span>
          <span>{ev.timestamp_pkt} ({ev.shift})</span>
        </div>
        <PlateOverlayImage
          src={ev.photo_url}
          bbox={ev.rekognition_bbox}
          plate={ev.display_plate}
          confidence={ev.rekognition_confidence}
        />
        <div className="bg-[#090d12] border border-[#233042] rounded-xl p-2.5 text-xs space-y-1">
          <div className="text-[10px] uppercase text-slate-400">{t.review.rawTokens}</div>
          <div className="font-mono text-slate-200" dir="ltr">
            {(ev.rekognition_raw_lines || []).join(" | ") || "(none)"}
          </div>
          <div className="text-slate-400 pt-1" dir="ltr">
            Weight: <span className="text-white font-mono font-bold">{Number(ev.weight_input_kg || ev.gross_kg || 0).toLocaleString()} kg</span> · {ev.commodity}
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex flex-col justify-between space-y-3">
        <div className="space-y-3">
          <div className="space-y-1.5">
            {(ev.flags || []).map((f, i) => (
              <div
                key={i}
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200"
              >
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-mono font-bold text-red-300 me-1.5" dir="ltr">[{f.code}]</span>
                  <span>{flagMsg(f)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{t.review.plateLabel}</label>
              <input
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="ICT-902"
                dir="ltr"
                className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{t.review.partyLabel}</label>
              <select
                value={partyId}
                onChange={(e) => {
                  const val = e.target.value;
                  setPartyId(val);
                  if (!val) setSaveTrusted(false);
                }}
                className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">N/A</option>
                {parties.map((p) => (
                  <option key={p.party_id} value={p.party_id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{t.review.classLabel}</label>
              <select
                value={vtype}
                onChange={(e) => setVtype(e.target.value)}
                className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">N/A</option>
                {Object.entries(rates || {}).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r.label_en} (PKR {r.fee_pkr ?? 0})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label
            className={`flex items-center gap-2 text-xs text-slate-300 ${
              !partyId ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            <input
              type="checkbox"
              checked={saveTrusted}
              disabled={!partyId}
              onChange={(e) => setSaveTrusted(e.target.checked)}
              className="accent-amber-500 rounded disabled:cursor-not-allowed"
            />
            {t.review.saveTrusted}
          </label>

          <div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.review.noteLabel}
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            />
          </div>

          {err && <div className="text-xs text-red-400">{err}</div>}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            onClick={() => act("APPROVE_KHATA")}
            disabled={busy || !canBillAccount}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition disabled:bg-slate-700 disabled:text-slate-400 disabled:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {t.review.approveKhata}
          </button>
          <button
            onClick={() => act("MARK_CASH")}
            disabled={busy || !canMarkCash}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition disabled:bg-slate-700 disabled:text-slate-400 disabled:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Banknote className="w-3.5 h-3.5" />
            {t.review.markCash}
          </button>
          <button
            onClick={() => act("REJECT")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b2432] hover:bg-red-500/20 border border-red-500/35 text-red-300 font-semibold text-xs transition"
          >
            <X className="w-3.5 h-3.5" />
            {t.review.reject}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ReviewQueuePage({ kantaId, events, parties, settings, lang, t, onRefresh }) {
  const pending = events.filter((e) => e.status === "PENDING_REVIEW");

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-white">{t.review.heading}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{t.review.sub}</p>
      </div>

      {pending.length === 0 ? (
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-10 text-center space-y-2">
          <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto" />
          <div className="text-sm text-slate-300">{t.review.empty}</div>
        </div>
      ) : (
        <div className="space-y-4">
          {pending.map((ev) => (
            <ReviewCard
              key={ev.ticket_id}
              ev={ev}
              parties={parties}
              rates={settings?.rates}
              kantaId={kantaId}
              lang={lang}
              t={t}
              onResolved={onRefresh}
            />
          ))}
        </div>
      )}
    </div>
  );
}
