import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  RefreshCw,
  Scale,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  WifiOff,
  CloudUpload,
} from "lucide-react";
import { api } from "../api";
import PlateOverlayImage from "./PlateOverlayImage";
import ParchiReceipt from "./ParchiReceipt";

const COMMODITIES = [
  "Weigh-Only (Kanta)",
  "Saria (Deformed Steel)",
  "Rebar Pillars (Precast)",
  "Bajri (Crush)",
  "Sand (Ravi)",
  "Cement (OPC Bags)",
];

const WEIGHT_PRESETS = [
  { label: "2,850 kg", val: 2850 },
  { label: "6,400 kg (Tare)", val: 6400 },
  { label: "11,200 kg", val: 11200 },
  { label: "12,100 kg (Drift)", val: 12100 },
  { label: "28,450 kg (Gross)", val: 28450 },
];

export default function LiveKantaPage({
  kantaId,
  settings,
  lang,
  t,
  offlineMode,
  offlineQueue,
  onAddOffline,
  onSyncOffline,
  onWeighComplete,
  onOpenReview,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [mirrored, setMirrored] = useState(false);

  const [sourceMode, setSourceMode] = useState("webcam"); // webcam | upload | sample
  const [previewDataUrl, setPreviewDataUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedSampleName, setSelectedSampleName] = useState("");

  const [weightKg, setWeightKg] = useState(28450);
  const [weighMode, setWeighMode] = useState("AUTO");
  const [commodity, setCommodity] = useState(COMMODITIES[1]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const [samples, setSamples] = useState([]);

  useEffect(() => {
    api.listSamples().then(setSamples).catch(() => {});
  }, []);

  const startWebcam = async () => {
    setCameraError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraActive(false);
      setCameraError(t.live.cameraUnavailable);
      return;
    }
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setSourceMode("webcam");
      setSelectedFile(null);
      setSelectedSampleName("");
      setPreviewDataUrl("");
    } catch {
      setCameraActive(false);
      setCameraError(t.live.cameraUnavailable);
    }
  };

  useEffect(() => {
    startWebcam();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const handleUploadPick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setSelectedSampleName("");
    setSourceMode("upload");
    const reader = new FileReader();
    reader.onload = () => setPreviewDataUrl(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleSamplePick = (name) => {
    setSelectedSampleName(name);
    setSelectedFile(null);
    setSourceMode("sample");
    setPreviewDataUrl(`/api/demo/samples/${encodeURIComponent(name)}`);
  };

  const captureBlobAndDataUrl = async () => {
    if (sourceMode === "upload" && selectedFile) {
      return { blob: selectedFile, filename: selectedFile.name || "upload.jpg", dataUrl: previewDataUrl };
    }
    if (sourceMode === "sample" && selectedSampleName) {
      const resp = await fetch(`/api/demo/samples/${encodeURIComponent(selectedSampleName)}`);
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.readAsDataURL(blob);
      });
      return { blob, filename: `${selectedSampleName}.jpg`, dataUrl };
    }
    if (!videoRef.current || !cameraActive || videoRef.current.videoWidth === 0) {
      throw new Error(t.live.cameraUnavailable);
    }
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    // Un-mirrored full-frame capture so Rekognition reads text left-to-right cleanly
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return { blob, filename: "webcam-capture.jpg", dataUrl };
  };

  const handleCaptureAndWeigh = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      const { blob, filename, dataUrl } = await captureBlobAndDataUrl();
      const eventUuid = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());

      if (offlineMode) {
        onAddOffline({
          client_event_id: eventUuid,
          kanta_id: kantaId,
          weight_kg: Number(weightKg),
          mode: weighMode,
          commodity,
          source: "offline_sync",
          filename,
          dataUrl,
          queued_at: new Date().toLocaleTimeString(),
        });
        setSubmitting(false);
        return;
      }

      const fd = new FormData();
      fd.append("image", blob, filename);
      fd.append("weight_kg", String(weightKg));
      fd.append("mode", weighMode);
      fd.append("commodity", commodity);
      fd.append("source", sourceMode);
      fd.append("client_event_id", eventUuid);

      const res = await api.weighVehicle(kantaId, fd);
      setLastResult(res);
      onWeighComplete();
    } catch (err) {
      setErrorMsg(err.message || "Weigh request failed");
    } finally {
      setSubmitting(false);
    }
  };

  const beaconState = submitting
    ? "AMBER"
    : lastResult?.beacon || "READY";

  const flagText = (f) => {
    if (lang === "ur") return f.message_ur;
    if (lang === "roman") return f.message_roman;
    return f.message_en;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left 7 Cols: Live Webcam + Digital Scale Indicator */}
      <div className="xl:col-span-7 space-y-5">
        {/* Camera Feed Card */}
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Camera className="w-4 h-4 text-amber-400" />
              {t.live.cameraTitle}
            </div>
            <div className="flex items-center gap-2">
              {sourceMode !== "webcam" && (
                <button
                  onClick={startWebcam}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {t.live.backToWebcam}
                </button>
              )}
              {sourceMode === "webcam" && cameraActive && (
                <button
                  onClick={() => setMirrored((m) => !m)}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                    mirrored
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                      : "bg-[#1b2432] text-slate-300 border-[#2b3a4f]"
                  }`}
                >
                  {t.live.mirror}
                </button>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#1b2432] hover:bg-[#233042] border border-[#2b3a4f] text-slate-200 transition"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" />
                {t.live.uploadPhoto}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadPick}
                className="hidden"
              />
            </div>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-[#090d12] border border-[#233042] aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                sourceMode === "webcam" && cameraActive ? "block" : "hidden"
              } ${mirrored ? "-scale-x-100" : ""}`}
            />

            {sourceMode === "webcam" && cameraActive && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-3/5 h-2/5 border-2 border-dashed border-amber-400/60 rounded-xl flex items-end justify-center pb-2">
                  <span className="px-2 py-0.5 rounded bg-slate-950/75 text-[10px] font-mono text-amber-300">
                    HOLD NUMBER PLATE HERE
                  </span>
                </div>
              </div>
            )}

            {sourceMode !== "webcam" && previewDataUrl && (
              <img
                src={previewDataUrl}
                alt="Selected preview"
                className="w-full h-full object-contain bg-[#090d12]"
              />
            )}

            {sourceMode === "webcam" && !cameraActive && (
              <div className="p-6 text-center space-y-2 max-w-md">
                <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-400">{cameraError || t.live.cameraUnavailable}</p>
                <button
                  onClick={startWebcam}
                  className="px-3 py-1.5 rounded-lg bg-[#1b2432] border border-[#2d3c52] text-xs text-slate-200 hover:bg-[#233042]"
                >
                  Retry Webcam
                </button>
              </div>
            )}
          </div>

          {/* Quick Demo Plate Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-slate-400">{t.live.sampleLabel}:</span>
            {samples.map((s) => (
              <button
                key={s.name}
                onClick={() => handleSamplePick(s.name)}
                title={s.hint}
                dir="ltr"
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
                  sourceMode === "sample" && selectedSampleName === s.name
                    ? "bg-amber-500 text-slate-950 border-amber-400 font-bold"
                    : "bg-[#090d12] text-slate-300 border-[#233042] hover:border-amber-500/50"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        {/* Digital Scale & Weigh Controls */}
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Scale className="w-4 h-4 text-emerald-400" />
              {t.live.scaleTitle}
            </div>
            <span className="text-[11px] font-mono text-slate-400" dir="ltr">
              9600-8-N-1 · LIVE
            </span>
          </div>

          {/* Glowing LED Readout */}
          <div className="bg-[#06090d] border border-[#1f2c3d] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500">
                {t.live.weightKg}
              </div>
              <div
                dir="ltr"
                className="led-readout font-mono font-bold text-4xl sm:text-5xl text-emerald-400 tabular-nums mt-1"
              >
                {Number(weightKg || 0).toLocaleString()} <span className="text-xl text-emerald-600">kg</span>
              </div>
            </div>
            <div className="w-full sm:w-44">
              <input
                type="number"
                min={100}
                max={80000}
                step={50}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                dir="ltr"
                className="w-full bg-[#111720] border border-[#233042] rounded-lg px-3 py-2 text-right font-mono text-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <input
            type="range"
            min={500}
            max={45000}
            step={50}
            value={Math.min(Math.max(weightKg || 500, 500), 45000)}
            onChange={(e) => setWeightKg(Number(e.target.value))}
            className="w-full accent-amber-500"
          />

          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {WEIGHT_PRESETS.map((p) => (
              <button
                key={p.val}
                onClick={() => setWeightKg(p.val)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
                  Number(weightKg) === p.val
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                    : "bg-[#090d12] text-slate-300 border-[#233042] hover:border-slate-500"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.live.weighMode}</label>
              <div className="grid grid-cols-2 gap-1.5 bg-[#090d12] p-1 rounded-xl border border-[#233042]">
                {[
                  { id: "AUTO", label: t.live.modeAuto },
                  { id: "SINGLE", label: t.live.modeSingle },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setWeighMode(m.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                      weighMode === m.id
                        ? "bg-amber-500 text-slate-950 font-semibold"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.live.commodity}</label>
              <select
                value={commodity}
                onChange={(e) => setCommodity(e.target.value)}
                className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              >
                {COMMODITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {offlineMode && (
            <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
              <span className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-400" />
                Offline Simulation Active ({offlineQueue.length} queued)
              </span>
              {offlineQueue.length > 0 && (
                <button
                  onClick={onSyncOffline}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {t.live.syncOffline} ({offlineQueue.length})
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-500/10 border border-red-500/40 rounded-xl px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            onClick={handleCaptureAndWeigh}
            disabled={submitting}
            className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition shadow-lg shadow-amber-500/15"
          >
            {submitting
              ? t.live.processing
              : offlineMode
              ? t.live.offlineSave
              : t.live.captureWeigh}
          </button>
        </div>
      </div>

      {/* Right 5 Cols: Driver Light + AWS Inspection + Printable Parchi */}
      <div className="xl:col-span-5 space-y-5">
        {/* Driver Beacon Card */}
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">{t.live.beaconTitle}</span>
            {lastResult?.ticket_id && (
              <span dir="ltr" className="text-xs font-mono text-slate-400">
                {lastResult.ticket_id}
              </span>
            )}
          </div>

          <div
            className={`rounded-xl p-4 border flex items-center gap-4 transition ${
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
              className={`w-12 h-12 rounded-full shrink-0 flex items-center justify-center ${
                beaconState === "GREEN"
                  ? "bg-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.75)]"
                  : beaconState === "AMBER"
                  ? "bg-amber-400 animate-pulse shadow-[0_0_24px_rgba(251,191,36,0.75)]"
                  : beaconState === "RED"
                  ? "bg-red-500 shadow-[0_0_24px_rgba(239,68,68,0.75)]"
                  : "bg-slate-700"
              }`}
            >
              {beaconState === "GREEN" && <CheckCircle2 className="w-7 h-7 text-slate-950" />}
              {beaconState === "RED" && <XCircle className="w-7 h-7 text-white" />}
              {beaconState === "AMBER" && <RefreshCw className="w-6 h-6 text-slate-950 animate-spin" />}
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

          {lastResult && (
            <>
              <PlateOverlayImage
                src={lastResult.photo_url}
                bbox={lastResult.rekognition_bbox}
                plate={lastResult.display_plate}
                confidence={lastResult.rekognition_confidence}
              />

              {/* AWS Latency Strip */}
              {lastResult.latencies_ms && (
                <div className="bg-[#090d12] border border-[#233042] rounded-xl p-2.5 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {t.live.latencies}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono" dir="ltr">
                    <span className="px-2 py-0.5 rounded bg-[#1b2432] text-sky-300">
                      S3: {lastResult.latencies_ms.s3_photo_ms}ms
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#1b2432] text-fuchsia-300">
                      Rekognition: {lastResult.latencies_ms.rekognition_ms}ms
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#1b2432] text-emerald-300">
                      PDF+S3: {lastResult.latencies_ms.pdf_s3_ms}ms
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#1b2432] text-amber-300">
                      DDB: {lastResult.latencies_ms.ddb_ms}ms
                    </span>
                    {lastResult.sns_message_id && (
                      <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300">
                        SNS Sent ({lastResult.latencies_ms.sns_ms}ms)
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Anomaly Badges */}
              {lastResult.flags?.length > 0 && (
                <div className="space-y-2 bg-red-500/10 border border-red-500/35 rounded-xl p-3">
                  {lastResult.flags.map((f, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-red-200">
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-mono font-bold text-red-300 me-1.5" dir="ltr">
                          [{f.code}]
                        </span>
                        <span>{flagText(f)}</span>
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={onOpenReview}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-semibold transition"
                  >
                    {t.live.goToReview}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Thermal Parchi Receipt */}
        {lastResult && (
          <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4">
            <ParchiReceipt
              event={lastResult}
              kantaName={settings?.name || kantaId}
              kantaLocation={settings?.location || ""}
              t={t}
            />
          </div>
        )}
      </div>
    </div>
  );
}
