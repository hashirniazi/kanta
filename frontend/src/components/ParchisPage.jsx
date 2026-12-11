import React, { useState } from "react";
import { Search, X } from "lucide-react";
import PlateOverlayImage from "./PlateOverlayImage";
import ParchiReceipt from "./ParchiReceipt";

const STATUS_BADGE = {
  RECORDED_KHATA: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  OPEN_FIRST_WEIGH: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  CASH_PAID: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  PENDING_REVIEW: "bg-red-500/15 text-red-300 border-red-500/35",
  REJECTED: "bg-slate-700/40 text-slate-400 border-slate-600/40",
  PAIRED_CLOSED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
};

export default function ParchisPage({ events, settings, t }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [shiftFilter, setShiftFilter] = useState("ALL");
  const [openOnly, setOpenOnly] = useState(false);
  const [selected, setSelected] = useState(null);

  const filtered = events.filter((ev) => {
    if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
    if (shiftFilter !== "ALL" && ev.shift !== shiftFilter) return false;
    if (openOnly && !ev.is_open) return false;
    const q = query.trim().toLowerCase();
    if (q) {
      const hay = `${ev.ticket_id} ${ev.display_plate} ${ev.party_name || ""} ${ev.commodity || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-white">{t.parchis.heading}</h2>
        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111720] border border-[#233042] text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
            className="accent-amber-500"
          />
          {t.parchis.openOnly}
        </label>
      </div>

      {/* Filters */}
      <div className="bg-[#111720] border border-[#233042] rounded-2xl p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute top-2.5 start-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.parchis.search}
            className="w-full bg-[#090d12] border border-[#233042] rounded-xl ps-9 pe-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-slate-100"
        >
          <option value="ALL">{t.parchis.allStatuses}</option>
          {Object.keys(STATUS_BADGE).map((st) => (
            <option key={st} value={st}>
              {t.parchi.statuses[st] || st}
            </option>
          ))}
        </select>

        <select
          value={shiftFilter}
          onChange={(e) => setShiftFilter(e.target.value)}
          className="bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-slate-100"
        >
          <option value="ALL">{t.parchis.allShifts}</option>
          <option value="NIGHT">NIGHT</option>
          <option value="DAY">DAY</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#111720] border border-[#233042] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#0d121a] text-slate-400 border-b border-[#233042]">
              <tr>
                <th className="py-3 px-4">{t.parchi.ticket}</th>
                <th className="py-3 px-4">{t.parchi.time}</th>
                <th className="py-3 px-4">{t.parchi.plate}</th>
                <th className="py-3 px-4">{t.parchi.party}</th>
                <th className="py-3 px-4">{t.parchi.gross} / {t.parchi.net}</th>
                <th className="py-3 px-4">{t.parchi.fee}</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e293b]">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {t.parchis.empty}
                  </td>
                </tr>
              )}
              {filtered.map((ev) => (
                <tr
                  key={ev.ticket_id}
                  onClick={() => setSelected(ev)}
                  className="hover:bg-[#1b2432]/70 cursor-pointer transition"
                >
                  <td className="py-3 px-4 font-mono font-semibold text-amber-300" dir="ltr">
                    {ev.ticket_id}
                  </td>
                  <td className="py-3 px-4 text-slate-300 font-mono" dir="ltr">
                    <div>{ev.timestamp_pkt}</div>
                    <span className="text-[10px] text-slate-500">
                      {ev.shift} · {ev.weigh_stage}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-white" dir="ltr">
                    {ev.display_plate}
                    <div className="text-[10px] font-normal text-slate-400">{ev.vehicle_type_label}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-200">
                    {ev.party_name || "Unassigned"}
                    <div className="text-[10px] text-slate-500">{ev.commodity}</div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-200" dir="ltr">
                    <div>{Number(ev.gross_kg || 0).toLocaleString()} kg</div>
                    <div className="text-[10px] text-emerald-400">
                      Net: {Number(ev.net_kg || 0).toLocaleString()} kg
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-white" dir="ltr">
                    PKR {Number(ev.fee_pkr || 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        STATUS_BADGE[ev.status] || "bg-slate-800 text-slate-300 border-slate-700"
                      }`}
                    >
                      {t.parchi.statuses[ev.status] || ev.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspection Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#111720] border border-[#233042] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="no-print flex items-center justify-between">
              <div className="font-mono font-bold text-amber-300" dir="ltr">
                {selected.ticket_id} · {selected.display_plate}
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="no-print space-y-3">
                <PlateOverlayImage
                  src={selected.photo_url}
                  bbox={selected.rekognition_bbox}
                  plate={selected.display_plate}
                  confidence={selected.rekognition_confidence}
                />
                <div className="bg-[#090d12] border border-[#233042] rounded-xl p-3 text-xs space-y-1 text-slate-300">
                  <div>{t.parchi.party}: <span className="text-white font-semibold">{selected.party_name || "Unassigned"}</span></div>
                  <div>Commodity: {selected.commodity}</div>
                  <div>Raw OCR: <span className="font-mono" dir="ltr">{(selected.rekognition_raw_lines || []).join(" | ") || "-"}</span></div>
                  {selected.review_note && <div>Review Note: {selected.review_note}</div>}
                </div>
              </div>
              <ParchiReceipt
                event={selected}
                kantaName={settings?.name}
                kantaLocation={settings?.location}
                t={t}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
