import React from "react";
import { Printer, Download, ExternalLink } from "lucide-react";

export default function ParchiReceipt({ event, kantaName, kantaLocation, t }) {
  if (!event) return null;

  const isRed = event.beacon === "RED" || event.status === "PENDING_REVIEW" || event.status === "REJECTED";
  const statusText = t.parchi.statuses[event.status] || event.status;

  return (
    <div className="space-y-3">
      {/* Action buttons (hidden during print) */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition"
        >
          <Printer className="w-3.5 h-3.5" />
          {t.parchi.print}
        </button>
        {event.pdf_url && (
          <a
            href={event.pdf_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-slate-200 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            {t.parchi.downloadPdf}
          </a>
        )}
        <a
          href={`/verify/${encodeURIComponent(event.ticket_id)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-slate-200 text-xs font-medium transition"
        >
          <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
          {t.parchi.verifyLink}
        </a>
      </div>

      {/* Realistic 80mm Warm-White Thermal Receipt */}
      <div
        dir="ltr"
        className="parchi-printable parchi-paper rounded-xl p-4 max-w-[320px] mx-auto border border-stone-300 font-mono text-xs"
      >
        <div className="text-center border-b border-dashed border-stone-400 pb-2.5">
          <div className="font-bold text-sm tracking-wider text-slate-900">
            {t.parchi.title}
          </div>
          <div className="font-semibold text-[11px] text-slate-800">{kantaName}</div>
          <div className="text-[10px] text-slate-500">{kantaLocation}</div>
        </div>

        <div className="py-2.5 space-y-1 text-[11px] border-b border-dashed border-stone-400">
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.ticket}</span>
            <span className="font-bold text-slate-900">{event.ticket_id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.time}</span>
            <span>{event.timestamp_pkt}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.shift}</span>
            <span>
              {event.shift} / {event.weigh_stage}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.plate}</span>
            <span className="font-bold text-slate-900 text-xs">{event.display_plate}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.vclass}</span>
            <span className="truncate max-w-[165px]">{event.vehicle_type_label || "-"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.party}</span>
            <span className="truncate max-w-[165px] font-semibold">
              {event.party_name || "Unassigned"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.parchi.commodity}</span>
            <span className="truncate max-w-[165px]">{event.commodity || "Weigh-Only"}</span>
          </div>
        </div>

        <div className="my-2.5 p-2.5 rounded-lg bg-stone-100 border border-stone-300 space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-600">{t.parchi.gross}</span>
            <span className="font-bold">{Number(event.gross_kg || 0).toLocaleString()} kg</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">{t.parchi.tare}</span>
            <span className="font-bold">{Number(event.tare_kg || 0).toLocaleString()} kg</span>
          </div>
          <div className="flex justify-between border-t border-stone-300 pt-1 text-sm">
            <span className="font-bold text-slate-900">{t.parchi.net}</span>
            <span className="font-bold text-slate-900">
              {Number(event.net_kg || 0).toLocaleString()} kg
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center text-xs font-bold py-1">
          <span>{t.parchi.fee}</span>
          <span>PKR {Number(event.fee_pkr || 0).toLocaleString()}</span>
        </div>

        <div
          className={`mt-1.5 py-1.5 px-2 rounded text-center font-bold text-[11px] border ${
            isRed
              ? "bg-red-100 text-red-900 border-red-300"
              : "bg-emerald-100 text-emerald-900 border-emerald-300"
          }`}
        >
          {statusText}
        </div>

        <div className="mt-3 flex flex-col items-center">
          <img
            src={`/api/qr/${encodeURIComponent(event.ticket_id)}`}
            alt="Verification QR"
            className="w-20 h-20 border border-stone-300 bg-white p-1"
          />
          <div className="text-[9px] text-slate-500 mt-1">
            Scan QR to verify S3 snapshot & record
          </div>
          <div className="text-[9px] font-bold text-slate-500 mt-0.5">
            SYNTHETIC / ANONYMISED DEMO DATA
          </div>
        </div>
      </div>
    </div>
  );
}
