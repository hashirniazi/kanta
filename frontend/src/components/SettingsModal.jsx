import React, { useEffect, useState } from "react";
import { X, Settings, ScrollText, WifiOff, MonitorPlay, Save } from "lucide-react";
import { api } from "../api";

export default function SettingsModal({
  kantaId,
  settings,
  offlineMode,
  onToggleOfflineMode,
  onClose,
  onSaved,
}) {
  const [tab, setTab] = useState("settings");
  const [form, setForm] = useState({
    night_start_hour: settings?.night_start_hour ?? 22,
    night_end_hour: settings?.night_end_hour ?? 6,
    auto_pass_night: settings?.auto_pass_night ?? true,
    active_shift_mode: settings?.active_shift_mode ?? "NIGHT",
    min_confidence_pct: settings?.min_confidence_pct ?? 85,
    tare_drift_pct: settings?.tare_drift_pct ?? 8,
  });
  const [audit, setAudit] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (tab === "audit") {
      api.getAudit(kantaId).then(setAudit).catch(() => {});
    }
  }, [tab, kantaId]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patchSettings(kantaId, {
        night_start_hour: Number(form.night_start_hour),
        night_end_hour: Number(form.night_end_hour),
        auto_pass_night: Boolean(form.auto_pass_night),
        active_shift_mode: form.active_shift_mode,
        min_confidence_pct: Number(form.min_confidence_pct),
        tare_drift_pct: Number(form.tare_drift_pct),
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[#111720] border border-[#233042] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab("settings")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                tab === "settings" ? "bg-amber-500 text-slate-950" : "bg-[#1b2432] text-slate-300"
              }`}
            >
              <Settings className="w-3.5 h-3.5" /> Yard Rules & Settings
            </button>
            <button
              onClick={() => setTab("audit")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                tab === "audit" ? "bg-amber-500 text-slate-950" : "bg-[#1b2432] text-slate-300"
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" /> Audit Log (DDB)
            </button>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === "settings" ? (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Active Shift Override</label>
                <select
                  value={form.active_shift_mode}
                  onChange={(e) => setForm({ ...form, active_shift_mode: e.target.value })}
                  className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-white"
                >
                  <option value="NIGHT">NIGHT (Post-10 PM Demo)</option>
                  <option value="DAY">DAY</option>
                  <option value="AUTO">AUTO (PKT Clock)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Min Rekognition Confidence (%)</label>
                <input
                  type="number"
                  step={1}
                  min={50}
                  max={99}
                  value={form.min_confidence_pct}
                  onChange={(e) => setForm({ ...form, min_confidence_pct: e.target.value })}
                  dir="ltr"
                  className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Max Tare Drift Tolerance (%)</label>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={40}
                  value={form.tare_drift_pct}
                  onChange={(e) => setForm({ ...form, tare_drift_pct: e.target.value })}
                  dir="ltr"
                  className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Night Start (Hr)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={form.night_start_hour}
                    onChange={(e) => setForm({ ...form, night_start_hour: e.target.value })}
                    dir="ltr"
                    className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Night End (Hr)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={form.night_end_hour}
                    onChange={(e) => setForm({ ...form, night_end_hour: e.target.value })}
                    dir="ltr"
                    className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#090d12] border border-[#233042] cursor-pointer">
              <input
                type="checkbox"
                checked={form.auto_pass_night}
                onChange={(e) => setForm({ ...form, auto_pass_night: e.target.checked })}
                className="accent-emerald-500"
              />
              <div>
                <div className="font-semibold text-white">Enable 24h Trusted-Fleet Auto-Pass</div>
                <div className="text-[11px] text-slate-400">
                  When disabled, night trucks require manual owner approval even if trusted.
                </div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#090d12] border border-[#233042] cursor-pointer">
              <input
                type="checkbox"
                checked={offlineMode}
                onChange={(e) => onToggleOfflineMode(e.target.checked)}
                className="accent-amber-500"
              />
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-400" />
                <div>
                  <div className="font-semibold text-white">Simulate Rural Internet Outage (Offline Spool)</div>
                  <div className="text-[11px] text-slate-400">
                    Queues captures in localStorage with an idempotency UUID until you click Sync to AWS.
                  </div>
                </div>
              </div>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <a
                href={`/bay-display?kanta=${encodeURIComponent(kantaId)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-slate-200"
              >
                <MonitorPlay className="w-4 h-4 text-emerald-400" />
                Open Fullscreen Driver Bay Light
              </a>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {audit.map((a) => (
              <div
                key={a.log_id}
                className="bg-[#090d12] border border-[#233042] rounded-xl p-2.5 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between font-mono text-[11px]" dir="ltr">
                  <span className="text-amber-300 font-bold">{a.action}</span>
                  <span className="text-slate-500">{a.timestamp_pkt}</span>
                </div>
                <div className="text-slate-200">{a.summary}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
