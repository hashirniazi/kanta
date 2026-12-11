import React, { useEffect, useState } from "react";
import { Plus, Save, Printer, Check } from "lucide-react";
import { api } from "../api";

export default function RateListPage({ kantaId, settings, t, onSaved }) {
  const [rates, setRates] = useState(settings?.rates || {});
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const [newKey, setNewKey] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newFirst, setNewFirst] = useState(600);
  const [newSecond, setNewSecond] = useState(200);
  const [newNight, setNewNight] = useState(100);
  const [newTare, setNewTare] = useState(5000);

  useEffect(() => {
    setRates(settings?.rates || {});
  }, [settings]);

  const updateField = (key, field, value) => {
    setRates((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: field.startsWith("label") ? value : Number(value || 0),
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedFlag(false);
    try {
      await api.replaceRates(kantaId, rates);
      setSavedFlag(true);
      onSaved();
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddType = (e) => {
    e.preventDefault();
    const slug = (newKey || newLabel).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!slug || !newLabel) return;
    setRates((prev) => ({
      ...prev,
      [slug]: {
        label_en: newLabel,
        label_roman: newLabel,
        label_ur: newLabel,
        first_weigh_pkr: Number(newFirst || 0),
        second_weigh_pkr: Number(newSecond || 0),
        night_surcharge_pkr: Number(newNight || 0),
        default_tare_kg: Number(newTare || 0),
      },
    }));
    setNewKey("");
    setNewLabel("");
    setShowAdd(false);
  };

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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs font-semibold text-slate-200"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.rates.addType}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs font-semibold text-slate-200"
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
          className="no-print bg-[#111720] border border-amber-500/40 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
        >
          <div className="col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Vehicle Class Name</label>
            <input
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g., Tanker / Container"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">1st (PKR)</label>
            <input
              type="number"
              value={newFirst}
              onChange={(e) => setNewFirst(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">2nd (PKR)</label>
            <input
              type="number"
              value={newSecond}
              onChange={(e) => setNewSecond(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Night +</label>
            <input
              type="number"
              value={newNight}
              onChange={(e) => setNewNight(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <button
            type="submit"
            className="py-1.5 px-3 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs"
          >
            Add Row
          </button>
        </form>
      )}

      <div className="rateboard-printable bg-[#111720] border border-[#233042] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#0d121a] text-slate-400 border-b border-[#233042]">
              <tr>
                <th className="py-3 px-4">{t.rates.vehicleClass}</th>
                <th className="py-3 px-4">{t.rates.firstSingle}</th>
                <th className="py-3 px-4">{t.rates.secondWeigh}</th>
                <th className="py-3 px-4">{t.rates.nightExtra}</th>
                <th className="py-3 px-4">{t.rates.defaultTare}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e293b]">
              {Object.entries(rates).map(([key, r]) => (
                <tr key={key}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-white">{r.label_en}</div>
                    <div className="text-[11px] text-slate-400">{r.label_ur}</div>
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      value={r.first_weigh_pkr}
                      onChange={(e) => updateField(key, "first_weigh_pkr", e.target.value)}
                      dir="ltr"
                      className="w-28 bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      value={r.second_weigh_pkr}
                      onChange={(e) => updateField(key, "second_weigh_pkr", e.target.value)}
                      dir="ltr"
                      className="w-28 bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      value={r.night_surcharge_pkr}
                      onChange={(e) => updateField(key, "night_surcharge_pkr", e.target.value)}
                      dir="ltr"
                      className="w-28 bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 font-mono text-amber-300"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      value={r.default_tare_kg}
                      onChange={(e) => updateField(key, "default_tare_kg", e.target.value)}
                      dir="ltr"
                      className="w-28 bg-[#090d12] border border-[#233042] rounded-lg px-2.5 py-1.5 font-mono text-slate-200"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
