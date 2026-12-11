import React from "react";
import {
  Camera,
  ShieldAlert,
  FileText,
  BookOpen,
  Tag,
  Settings,
  Moon,
  Sun,
  MapPin,
} from "lucide-react";

export default function Sidebar({
  kantas,
  selectedKantaId,
  onSelectKanta,
  settings,
  onToggleShift,
  onOpenSettings,
  activeTab,
  onSelectTab,
  pendingCount,
  t,
}) {
  const isNight = settings?.current_shift === "NIGHT";

  const navItems = [
    { id: "live", label: t.tabs.live, icon: Camera },
    { id: "review", label: t.tabs.review, icon: ShieldAlert, badge: pendingCount },
    { id: "parchis", label: t.tabs.parchis, icon: FileText },
    { id: "khata", label: t.tabs.khata, icon: BookOpen },
    { id: "rates", label: t.tabs.rates, icon: Tag },
  ];

  return (
    <aside className="no-print w-full lg:w-64 shrink-0 bg-[#111720] border-b lg:border-b-0 lg:border-e border-[#233042] flex flex-col justify-between">
      <div className="p-4 space-y-4">
        {/* Top-left Brand + Location / Kanta ID + Settings */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <span className="font-mono font-bold text-amber-400 text-lg">K</span>
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base tracking-tight text-white leading-tight">
                Kanta
              </div>
              <div className="text-[11px] text-slate-400 truncate">{t.brandSub}</div>
            </div>
          </div>
          <button
            onClick={onOpenSettings}
            title={t.settings}
            className="p-2 rounded-lg bg-[#1b2432] hover:bg-[#233042] border border-[#2b3a4f] text-slate-300 hover:text-amber-300 transition"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Location / Kanta Switcher */}
        <div className="bg-[#090d12] border border-[#233042] rounded-xl p-2.5 space-y-2">
          <label className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400 font-medium">
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span dir="ltr">{selectedKantaId}</span>
          </label>
          <select
            value={selectedKantaId}
            onChange={(e) => onSelectKanta(e.target.value)}
            className="w-full bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          >
            {kantas.map((k) => (
              <option key={k.kanta_id} value={k.kanta_id}>
                {k.kanta_id} · {k.name}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              onClick={onToggleShift}
              title="Click to switch Night / Day shift mode for demo"
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                isNight
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25"
                  : "bg-sky-500/15 text-sky-300 border-sky-500/40 hover:bg-sky-500/25"
              }`}
            >
              <span className="flex items-center gap-1.5">
                {isNight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {isNight ? t.nightMode : t.dayMode}
              </span>
              <span className="text-[10px] opacity-75 font-mono" dir="ltr">
                {settings?.active_shift_mode || "AUTO"}
              </span>
            </button>
          </div>
        </div>

        {/* 5 Clean Navigation Tabs */}
        <nav className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-1 gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition border ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-sm"
                    : "bg-transparent text-slate-300 border-transparent hover:bg-[#1b2432] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold font-mono bg-red-500 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden lg:block p-4 border-t border-[#233042] text-[11px] text-slate-500 space-y-1">
        <div className="flex items-center justify-between">
          <span>S3 + Rekognition + DDB</span>
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400"></span>
        </div>
        <div className="truncate" dir="ltr">
          {settings?.location || "Rawalpindi / Islamabad"}
        </div>
      </div>
    </aside>
  );
}
