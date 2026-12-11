import React, { useEffect, useState } from "react";
import { Plus, Save, Printer, Check, Trash2 } from "lucide-react";
import { api } from "../api";

export default function RateListPage({ kantaId, settings, t, onSaved }) {
  const [rates, setRates] = useState(settings?.rates || {});
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const [newLabel, setNewLabel] = useState("");
  const [newFee, setNewFee] = useState(600);

  useEffect(() => {
    setRates(settings?.rates || {});
  }, [settings]);

  const updateFee = (key, value) => {
    setRates((prev) => ({
      ...prev,
      [key]: {
        label_en: prev[key].label_en,
        label_roman: prev[key].label_roman || prev[key].label_en,
        label_ur: prev[key].label_ur || prev[key].label_en,
        fee_pkr: Number(value || 0),
      },
    }));
  };

  const handleDeleteRow = (key) => {
    if (Object.keys(rates).length <= 1) return;
    setRates((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedFlag(false);
    try {
      const normalized = {};
      Object.entries(rates).forEach(([k, r]) => {
        normalized[k] = {
          label_en: r.label_en,
          label_roman: r.label_roman || r.label_en,
          label_ur: r.label_ur || r.label_en,
          fee_pkr: Number(r.fee_pkr ?? r.first_weigh_pkr ?? 0),
        };
      });
      await api.replaceRates(kantaId, normalized);
      setSavedFlag(true);
      onSaved();
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddType = (e) => {
    e.preventDefault();
    const slug = newLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!slug || !newLabel.trim()) return;
    setRates((prev) => ({
      ...prev,
      [slug]: {
        label_en: newLabel.trim(),
        label_roman: newLabel.trim(),
        label_ur: newLabel.trim(),
        fee_pkr: Number(newFee || 0),
      },
    }));
    setNewLabel("");
    setNewFee(600);
    setShowAdd(false);
  };

  const entries = Object.entries(rates);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">{t.rates.heading}</h2>
          <p className="text-xs text-slate-400 mt-0.5">{t.rates.sub}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs font-semibold text-slate-200 hover:bg-[#233042]"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.rates.addType}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs font-semibold text-slate-200 hover:bg-[#233042]"
          >
            <Printer className="w-3.5 h-3.5 text-sky-400" />
            {t.rates.printBtn}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            {savedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {savedFlag ? "Saved" : t.rates.saveBtn}
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddType}
          className="no-print bg-[#111720] border border-amber-500/40 rounded-2xl p-4 flex flex-wrap gap-3 items-end"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] text-slate-400 mb-1">Vehicle Class Name</label>
            <input
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g., Tanker / Container"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="w-40">
            <label className="block text-[11px] text-slate-400 mb-1">{t.rates.weighCost}</label>
            <input
              type="number"
              min={0}
              required
              value={newFee}
              onChange={(e) => setNewFee(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            className="py-1.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
          >
            {t.khata.addBtn}
          </button>
        </form>
      )}

      <div className="rateboard-printable bg-[#111720] border border-[#233042] rounded-2xl overflow-hidden max-w-3xl">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#0d121a] text-slate-400 border-b border-[#233042]">
            <tr>
              <th className="py-3 px-4">{t.rates.vehicleClass}</th>
              <th className="py-3 px-4 text-right">{t.rates.weighCost}</th>
              <th className="no-print py-3 px-3 w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e293b]">
            {entries.map(([key, r]) => (
              <tr key={key} className="hover:bg-[#1b2432]/40">
                <td className="py-3 px-4">
                  <div className="font-semibold text-white text-sm">{r.label_en}</div>
                  <div className="text-[11px] text-slate-400">{r.label_ur}</div>
                </td>
                <td className="py-3 px-4 text-right">
                  <input
                    type="number"
                    min={0}
                    value={r.fee_pkr ?? r.first_weigh_pkr ?? 0}
                    onChange={(e) => updateFee(key, e.target.value)}
                    dir="ltr"
                    className="w-32 bg-[#090d12] border border-[#233042] rounded-lg px-3 py-1.5 font-mono text-sm text-amber-300 text-right focus:outline-none focus:border-amber-500"
                  />
                </td>
                <td className="no-print py-3 px-3 text-right">
                  {entries.length > 1 && (
                    <button
                      onClick={() => handleDeleteRow(key)}
                      title="Remove class"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
