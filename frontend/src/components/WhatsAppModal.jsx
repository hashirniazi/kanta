import React, { useEffect, useState } from "react";
import { Check, Copy, MessageCircle, X } from "lucide-react";
import { api } from "../api";

export default function WhatsAppModal({ kantaId, party, initialLang, onClose, onConfirmed }) {
  const [msgLang, setMsgLang] = useState(initialLang || "roman");
  const [message, setMessage] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .whatsappPreview(kantaId, party.party_id, msgLang)
      .then((res) => {
        setMessage(res.message);
        setPhoneDigits(res.phone_digits);
      })
      .finally(() => setLoading(false));
  }, [kantaId, party.party_id, msgLang]);

  const builtWaUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;

  const handleConfirm = async () => {
    await api.whatsappConfirm(kantaId, party.party_id, {
      lang: msgLang,
      message,
      wa_url: builtWaUrl,
    });
    window.open(builtWaUrl, "_blank", "noopener,noreferrer");
    onConfirmed();
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[#111720] border border-[#233042] rounded-2xl max-w-xl w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            Review WhatsApp Statement (HITL)
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#1b2432] text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            To: <span className="text-white font-semibold">{party.name}</span>{" "}
            <span className="font-mono" dir="ltr">({party.phone})</span>
          </span>
          <div className="inline-flex bg-[#090d12] border border-[#233042] rounded-lg p-0.5" dir="ltr">
            {[
              { id: "roman", label: "Roman" },
              { id: "ur", label: "اردو" },
              { id: "en", label: "EN" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setMsgLang(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs ${
                  msgLang === opt.id ? "bg-emerald-500 text-slate-950 font-semibold" : "text-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={11}
          value={loading ? "Loading statement..." : message}
          onChange={(e) => setMessage(e.target.value)}
          dir={msgLang === "ur" ? "rtl" : "ltr"}
          className="w-full bg-[#090d12] border border-[#233042] rounded-xl p-3 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b2432] border border-[#2d3c52] text-xs text-slate-200"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy Message"}
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-2 rounded-xl bg-[#1b2432] text-xs text-slate-300">
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Confirm & Open WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
