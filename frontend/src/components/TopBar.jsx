import React from "react";
import { MonitorPlay, Cloud, ShieldCheck } from "lucide-react";

export default function TopBar({
  title,
  lang,
  onChangeLang,
  selectedKantaId,
  awsHealth,
  t,
}) {
  return (
    <header className="no-print bg-[#111720] border-b border-[#233042] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-lg font-semibold text-white truncate">{title}</h1>
        <span
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
          dir="ltr"
        >
          <Cloud className="w-3 h-3" />
          {t.awsLive} · {awsHealth?.region || "us-east-1"}
        </span>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        <span
          className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/10 text-amber-300 border border-amber-500/25"
          title="Hackathon Rule 4: Demo accounts and plates are synthetic"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {t.syntheticBadge}
        </span>

        <a
          href={`/bay-display?kanta=${encodeURIComponent(selectedKantaId)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-slate-200 transition"
        >
          <MonitorPlay className="w-3.5 h-3.5 text-emerald-400" />
          {t.bayLightBtn}
        </a>

        {/* 3-Way Language Toggle: EN | Roman | اردو */}
        <div
          className="inline-flex items-center bg-[#090d12] border border-[#233042] rounded-lg p-0.5"
          dir="ltr"
        >
          {[
            { id: "en", label: "EN" },
            { id: "roman", label: "Roman" },
            { id: "ur", label: "اردو" },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => onChangeLang(opt.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                lang === opt.id
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
