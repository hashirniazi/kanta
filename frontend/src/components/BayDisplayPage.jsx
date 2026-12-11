import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import { api } from "../api";

export default function BayDisplayPage() {
  const params = new URLSearchParams(window.location.search);
  const kantaId = params.get("kanta") || "KNT-01";
  const [data, setData] = useState(null);
  const [soundOn, setSoundOn] = useState(false);
  const lastTicketRef = useRef("");

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await api.getBeacon(kantaId);
        if (!active) return;
        setData(res);
        const tId = res?.last_beacon?.ticket_id || "";
        if (soundOn && tId && tId !== lastTicketRef.current && window.speechSynthesis) {
          lastTicketRef.current = tId;
          const isGreen = res.last_beacon.beacon === "GREEN";
          const utter = new SpeechSynthesisUtterance(
            isGreen
              ? `Vehicle ${res.last_beacon.display_plate} cleared. Take your parchi and proceed.`
              : `Hold. Vehicle ${res.last_beacon.display_plate} sent to owner review queue.`
          );
          window.speechSynthesis.speak(utter);
        } else if (tId) {
          lastTicketRef.current = tId;
        }
      } catch {
        // ignore transient poll error
      }
    };
    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [kantaId, soundOn]);

  const b = data?.last_beacon || {};
  const isGreen = b.beacon !== "RED";

  return (
    <div
      className={`min-h-screen flex flex-col justify-between p-6 sm:p-10 transition-colors duration-500 ${
        isGreen ? "bg-[#06130e]" : "bg-[#1a0709]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-slate-400">
            {data?.kanta_id || kantaId} · {data?.current_shift || "NIGHT"} SHIFT DRIVER BEACON
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">{data?.kanta_name || "Kanta Bay"}</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            SYNTHETIC DEMO
          </span>
          <button
            onClick={() => setSoundOn((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-200"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            {soundOn ? "Voice On" : "Voice Muted"}
          </button>
        </div>
      </div>

      <div className="my-auto py-8 flex flex-col items-center text-center space-y-6">
        <div
          className={`w-44 h-44 sm:w-56 sm:h-56 rounded-full flex items-center justify-center transition-all duration-500 ${
            isGreen
              ? "bg-emerald-500 shadow-[0_0_90px_rgba(16,185,129,0.75)]"
              : "bg-red-500 shadow-[0_0_90px_rgba(239,68,68,0.8)]"
          }`}
        >
          {isGreen ? (
            <CheckCircle2 className="w-28 h-28 text-slate-950" />
          ) : (
            <XCircle className="w-28 h-28 text-white" />
          )}
        </div>

        <div className="space-y-2 max-w-2xl">
          <div className="text-3xl sm:text-5xl font-bold text-white font-arabic" dir="rtl">
            {isGreen ? "مکمل — پرچی لیں اور جائیں" : "رک جائیں — مالک کی منظوری کا انتظار کریں"}
          </div>
          <div className={`text-xl sm:text-3xl font-bold ${isGreen ? "text-emerald-300" : "text-red-300"}`}>
            {isGreen
              ? "CLEARED — Take Printed Receipt & Proceed"
              : "HOLD — Sent to Owner Review Queue"}
          </div>
          <div className="text-sm text-slate-300">
            {isGreen
              ? "MUKAMMAL — Parchi lein aur aage barhein"
              : "RUK JAAYEIN — Malik / Operator se rabta karein"}
          </div>
        </div>
      </div>

      <div className="bg-black/40 border border-slate-800 rounded-2xl p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 font-mono text-xs">
        <div>
          <div className="text-slate-400 text-[10px]">TICKET</div>
          <div className="text-amber-300 font-bold text-sm">{b.ticket_id || "-"}</div>
        </div>
        <div>
          <div className="text-slate-400 text-[10px]">PLATE</div>
          <div className="text-white font-bold text-sm">{b.display_plate || "-"}</div>
        </div>
        <div>
          <div className="text-slate-400 text-[10px]">PARTY</div>
          <div className="text-slate-200 truncate">{b.party_name || "-"}</div>
        </div>
        <div>
          <div className="text-slate-400 text-[10px]">GROSS / NET</div>
          <div className="text-emerald-300 font-bold text-sm">
            {Number(b.gross_kg || 0).toLocaleString()} / {Number(b.net_kg || 0).toLocaleString()} kg
          </div>
        </div>
        <div>
          <div className="text-slate-400 text-[10px]">FEE / STATUS</div>
          <div className="text-white font-bold text-sm">
            PKR {Number(b.fee_pkr || 0).toLocaleString()} · {b.status || "-"}
          </div>
        </div>
      </div>
    </div>
  );
}
