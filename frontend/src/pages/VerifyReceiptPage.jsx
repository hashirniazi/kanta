import React, { useEffect, useState } from "react";
import { ShieldCheck, Download, ArrowLeft } from "lucide-react";
import { api } from "../api";
import PlateOverlayImage from "../components/PlateOverlayImage";

export default function VerifyReceiptPage({ ticketId }) {
  const [ev, setEv] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .verifyTicket(ticketId)
      .then(setEv)
      .catch((e) => setErr(e.message || "Slip not found"));
  }, [ticketId]);

  if (err) {
    return (
      <div className="min-h-screen bg-[#090d12] flex items-center justify-center p-6">
        <div className="bg-[#111720] border border-red-500/40 rounded-2xl p-6 max-w-md w-full text-center space-y-3">
          <div className="text-red-400 font-bold">Verification Failed</div>
          <div className="text-xs text-slate-300">{err}</div>
          <a href="/" className="inline-flex items-center gap-1.5 text-xs text-amber-400">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Kanta Console
          </a>
        </div>
      </div>
    );
  }

  if (!ev) {
    return (
      <div className="min-h-screen bg-[#090d12] flex items-center justify-center text-xs text-slate-400">
        Verifying ticket {ticketId} against AWS DynamoDB & S3...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d12] p-4 sm:p-8 flex items-center justify-center">
      <div className="bg-[#111720] border border-[#233042] rounded-2xl max-w-xl w-full p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            Verified Digital Receipt (AWS S3 + DynamoDB)
          </div>
          <span className="font-mono text-xs text-amber-300 font-bold">{ev.ticket_id}</span>
        </div>

        <div className="text-xs text-slate-400">
          <span className="text-white font-semibold">{ev.kanta_name}</span> · {ev.kanta_location}
        </div>

        <PlateOverlayImage
          src={ev.photo_url}
          bbox={ev.rekognition_bbox}
          plate={ev.display_plate}
          confidence={ev.rekognition_confidence}
        />

        <div className="grid grid-cols-3 gap-3 bg-[#090d12] border border-[#233042] rounded-xl p-3 font-mono text-xs">
          <div>
            <div className="text-slate-400 text-[10px]">GROSS</div>
            <div className="text-white font-bold text-sm">{Number(ev.gross_kg || 0).toLocaleString()} kg</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">TARE</div>
            <div className="text-white font-bold text-sm">{Number(ev.tare_kg || 0).toLocaleString()} kg</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">NET</div>
            <div className="text-emerald-400 font-bold text-sm">{Number(ev.net_kg || 0).toLocaleString()} kg</div>
          </div>
        </div>

        <div className="text-xs text-slate-300 space-y-1 font-mono">
          <div>Account: <span className="text-white">{ev.party_name || "Unassigned"}</span></div>
          <div>Vehicle: <span className="text-white">{ev.vehicle_type_label}</span></div>
          <div>Commodity: <span className="text-white">{ev.commodity}</span></div>
          <div>Fee / Status: <span className="text-amber-300 font-bold">PKR {Number(ev.fee_pkr || 0).toLocaleString()} · {ev.status}</span></div>
          <div>Timestamp: <span className="text-slate-400">{ev.timestamp_pkt}</span></div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#233042]">
          <span className="text-[10px] text-slate-500">SYNTHETIC / ANONYMISED DEMO DATA</span>
          <div className="flex gap-2">
            {ev.pdf_url && (
              <a
                href={ev.pdf_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download 80mm PDF
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
