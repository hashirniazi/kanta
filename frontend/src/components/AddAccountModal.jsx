import React, { useState } from "react";
import { Plus, Truck, X } from "lucide-react";
import { api } from "../api";

export default function AddAccountModal({ rates, kantaId, t, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("92300");
  const [creditLimit, setCreditLimit] = useState(50000);
  const [notes, setNotes] = useState("");
  const [vehicles, setVehicles] = useState([
    { plate: "", vehicle_type: "", baseline_tare_kg: "", trusted: true },
  ]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const hasInvalidVehicle = vehicles.some((v) => v.plate.trim().length > 0 && !v.vehicle_type);

  const addRow = () =>
    setVehicles((prev) => [
      ...prev,
      { plate: "", vehicle_type: "", baseline_tare_kg: "", trusted: true },
    ]);

  const removeRow = (idx) => {
    if (vehicles.length <= 1) return;
    setVehicles((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateRow = (idx, field, val) => {
    setVehicles((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const cleanVehicles = vehicles
        .filter((v) => v.plate.trim().length > 0)
        .map((v) => ({
          plate: v.plate.trim().toUpperCase(),
          vehicle_type: v.vehicle_type,
          baseline_tare_kg: Number(v.baseline_tare_kg || 0),
          trusted: Boolean(v.trusted),
        }));
      const created = await api.createParty(kantaId, {
        name: name.trim(),
        phone: phone.trim(),
        credit_limit_pkr: Number(creditLimit || 0),
        notes: notes.trim(),
        vehicles: cleanVehicles,
      });
      onCreated(created);
    } catch (e2) {
      setErr(e2.message || "Could not create account");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="bg-[#111720] border border-[#233042] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Add Business Account & Fleet</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Business / Owner Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Margalla Steel Supply (Demo)"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Credit Limit (PKR)</label>
            <input
              type="number"
              min={0}
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">WhatsApp Number</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923000000199"
              dir="ltr"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Notes (Optional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Night-shift steel & stone contractor"
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="bg-[#090d12] border border-[#233042] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              {t.khata.vehiclesTitle}
            </span>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1b2432] hover:bg-[#233042] border border-[#2d3c52] text-xs text-slate-200"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.khata.addVehicleBtn}
            </button>
          </div>

          <div className="grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-slate-500 px-0.5">
            <div className="col-span-4">Plate #</div>
            <div className="col-span-4">Vehicle Type</div>
            <div className="col-span-2">{t.khata.defaultTare}</div>
            <div className="col-span-2 text-right">24h Auto</div>
          </div>

          {vehicles.map((v, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                value={v.plate}
                onChange={(e) => updateRow(idx, "plate", e.target.value.toUpperCase())}
                placeholder="ICT-902"
                dir="ltr"
                className="col-span-4 bg-[#111720] border border-[#233042] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
              />
              <select
                value={v.vehicle_type}
                onChange={(e) => updateRow(idx, "vehicle_type", e.target.value)}
                className="col-span-4 bg-[#111720] border border-[#233042] rounded-lg px-2 py-1.5 text-xs text-white"
              >
                <option value="">N/A</option>
                {Object.entries(rates || {}).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r.label_en}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={v.baseline_tare_kg}
                onChange={(e) => updateRow(idx, "baseline_tare_kg", e.target.value)}
                placeholder="e.g. 6400"
                dir="ltr"
                className="col-span-2 bg-[#111720] border border-[#233042] rounded-lg px-2 py-1.5 text-xs font-mono text-white"
              />
              <div className="col-span-2 flex items-center justify-end gap-1.5">
                <input
                  type="checkbox"
                  checked={v.trusted}
                  onChange={(e) => updateRow(idx, "trusted", e.target.checked)}
                  className="accent-emerald-500"
                />
                {vehicles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="p-1 text-slate-500 hover:text-red-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {err && <div className="text-xs text-red-400">{err}</div>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#1b2432] text-xs text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !name.trim() || hasInvalidVehicle}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition disabled:bg-slate-700 disabled:text-slate-400 disabled:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Saving..." : "Save Account & Vehicles"}
          </button>
        </div>
      </form>
    </div>
  );
}
