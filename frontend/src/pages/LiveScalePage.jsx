import React, { useEffect, useRef, useState } from "react";
import { Camera, Upload, RefreshCw, Scale, AlertTriangle, WifiOff, CloudUpload, X } from "lucide-react";
import { api } from "../api";
import { COMMODITIES, WEIGHT_PRESETS } from "../constants";
import PlateOverlayImage from "../components/PlateOverlayImage";
import ParchiReceipt from "../components/ParchiReceipt";
import SignalBeacon from "../components/SignalBeacon";

export default function LiveScalePage({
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

  const [sourceMode, setSourceMode] = useState("webcam");
  const [previewDataUrl, setPreviewDataUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedSampleName, setSelectedSampleName] = useState("");

  const [weightKg, setWeightKg] = useState(28450);
  const [weighMode, setWeighMode] = useState("AUTO");
  const [commodity, setCommodity] = useState(COMMODITIES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const [samples, setSamples] = useState([]);
  const [sampleGroup, setSampleGroup] = useState("irl");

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
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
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

  const beaconState = submitting ? "AMBER" : lastResult?.beacon || "READY";
  const flagText = (f) => (lang === "ur" ? f.message_ur : lang === "roman" ? f.message_roman : f.message_en);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-7 space-y-4">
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

          <div className="relative rounded-xl overflow-hidden bg-[#090d12] border border-[#233042] aspect-[16/10] max-h-[300px] w-full flex items-center justify-center">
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
              <img src={previewDataUrl} alt="Selected preview" className="w-full h-full object-contain bg-[#090d12]" />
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

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex bg-[#090d12] border border-[#233042] rounded-lg p-0.5 text-[11px]">
                {[
                  { id: "irl", label: t.live.groupIrl },
                  { id: "card", label: t.live.groupCards },
                ].map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setSampleGroup(g.id)}
                    className={`px-2 py-0.5 rounded-md font-medium transition ${
                      sampleGroup === g.id ? "bg-[#1b2432] text-amber-300" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              {samples
                .filter((s) => (s.group || "card") === sampleGroup)
                .map((s) => (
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
                    {s.plate || s.name}
                  </button>
                ))}
            </div>
            {sourceMode === "sample" && selectedSampleName && (
              <div className="text-[11px] text-slate-400">
                {samples.find((s) => s.name === selectedSampleName)?.hint}
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Scale className="w-4 h-4 text-emerald-400" />
              {t.live.scaleTitle}
            </div>
            <div className="flex flex-wrap gap-1.5" dir="ltr">
              {WEIGHT_PRESETS.map((p) => (
                <button
                  key={p.val}
                  onClick={() => setWeightKg(p.val)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
                    Number(weightKg) === p.val
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                      : "bg-[#090d12] text-slate-400 border-[#233042] hover:text-slate-200"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#06090d] border border-[#1f2c3d] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div dir="ltr" className="led-readout font-mono font-bold text-3xl sm:text-4xl text-emerald-400 tabular-nums">
              {Number(weightKg || 0).toLocaleString()} <span className="text-lg text-emerald-600">kg</span>
            </div>
            <input
              type="number"
              min={100}
              max={80000}
              step={50}
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              dir="ltr"
              aria-label={t.live.weightKg}
              className="w-36 bg-[#111720] border border-[#233042] rounded-lg px-3 py-1.5 text-right font-mono text-base text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
            <div className="grid grid-cols-2 gap-1 bg-[#090d12] p-1 rounded-xl border border-[#233042]">
              {[
                { id: "AUTO", label: t.live.modeAuto },
                { id: "SINGLE", label: t.live.modeSingle },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setWeighMode(m.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                    weighMode === m.id ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <select
              value={commodity}
              onChange={(e) => setCommodity(e.target.value)}
              aria-label={t.live.commodity}
              className="w-full bg-[#090d12] border border-[#233042] rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {COMMODITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {offlineMode && (
            <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
              <span className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-400" />
                Offline Queue ({offlineQueue.length})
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
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition shadow-lg shadow-amber-500/15"
          >
            {submitting ? t.live.processing : offlineMode ? t.live.offlineSave : t.live.captureWeigh}
          </button>
        </div>
      </div>

      <div className="xl:col-span-5 space-y-4">
        <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">{t.live.beaconTitle}</span>
            {lastResult && (
              <div className="flex items-center gap-2">
                {lastResult.ticket_id && (
                  <span dir="ltr" className="text-xs font-mono text-slate-400">
                    {lastResult.ticket_id}
                  </span>
                )}
                <button
                  onClick={() => setLastResult(null)}
                  title="Close result"
                  aria-label="Close result"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#1b2432] transition no-print"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <SignalBeacon beaconState={beaconState} lastResult={lastResult} t={t} />

          {lastResult && (
            <>
              <PlateOverlayImage
                src={lastResult.photo_url}
                bbox={lastResult.rekognition_bbox}
                plate={lastResult.display_plate}
                confidence={lastResult.rekognition_confidence}
              />

              {lastResult.latencies_ms && (
                <div dir="ltr" className="text-[11px] font-mono text-slate-400 px-1">
                  S3 {lastResult.latencies_ms.s3_photo_ms}ms · Rekognition{" "}
                  {lastResult.latencies_ms.rekognition_ms}ms · PDF{" "}
                  {lastResult.latencies_ms.pdf_s3_ms}ms · DDB{" "}
                  {lastResult.latencies_ms.ddb_ms}ms
                  {lastResult.sns_message_id && <span className="text-red-400"> · SNS sent</span>}
                </div>
              )}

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

        {lastResult && (
          <div className="bg-[#111720] border border-[#233042] rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2 no-print">
              <span className="text-xs font-semibold text-slate-300">
                {t.tabs?.parchis || "Receipt"}
              </span>
              <button
                onClick={() => setLastResult(null)}
                title="Close receipt"
                aria-label="Close receipt"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#1b2432] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
