import React from "react";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";

export default function SignalBeacon({ beaconState, lastResult, t }) {
  return (
    <div
      className={`rounded-xl p-3.5 border flex items-center gap-3.5 transition ${
        beaconState === "GREEN"
          ? "bg-emerald-500/10 border-emerald-500/40"
          : beaconState === "AMBER"
          ? "bg-amber-500/10 border-amber-500/40"
          : beaconState === "RED"
          ? "bg-red-500/10 border-red-500/45"
          : "bg-[#090d12] border-[#233042]"
      }`}
    >
      <div
        className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center ${
          beaconState === "GREEN"
            ? "bg-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.75)]"
            : beaconState === "AMBER"
            ? "bg-amber-400 animate-pulse shadow-[0_0_24px_rgba(251,191,36,0.75)]"
            : beaconState === "RED"
            ? "bg-red-500 shadow-[0_0_24px_rgba(239,68,68,0.75)]"
            : "bg-slate-700"
        }`}
      >
        {beaconState === "GREEN" && <CheckCircle2 className="w-6 h-6 text-slate-950" />}
        {beaconState === "RED" && <XCircle className="w-6 h-6 text-white" />}
        {beaconState === "AMBER" && <RefreshCw className="w-5 h-5 text-slate-950 animate-spin" />}
      </div>
      <div className="min-w-0">
        <div className="font-bold text-sm text-white">
          {beaconState === "GREEN"
            ? t.live.greenMsg
            : beaconState === "AMBER"
            ? t.live.amberMsg
            : beaconState === "RED"
            ? t.live.redMsg
            : t.live.readyMsg}
        </div>
        {lastResult && (
          <div className="text-xs text-slate-300 mt-0.5" dir="ltr">
            {lastResult.display_plate} · {lastResult.party_name || "Unassigned"} · PKR{" "}
            {Number(lastResult.fee_pkr || 0).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}
