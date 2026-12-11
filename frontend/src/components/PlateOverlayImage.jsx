import React from "react";

export default function PlateOverlayImage({
  src,
  bbox,
  plate,
  confidence,
  alt = "Truck snapshot",
  className = "",
}) {
  if (!src) {
    return (
      <div className={`bg-[#090d12] border border-[#233042] rounded-xl h-44 flex items-center justify-center text-xs text-slate-500 ${className}`}>
        No S3 snapshot available
      </div>
    );
  }

  return (
    <div className={`relative rounded-xl border border-[#233042] bg-[#090d12] p-1 flex items-center justify-center ${className}`}>
      <div className="relative inline-block max-w-full">
        <img src={src} alt={alt} className="block max-h-56 w-auto max-w-full rounded-lg" />
        {bbox && bbox.width > 0 && bbox.height > 0 && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <rect
              x={bbox.left * 100}
              y={bbox.top * 100}
              width={bbox.width * 100}
              height={bbox.height * 100}
              fill="rgba(16, 185, 129, 0.12)"
              stroke="#10b981"
              strokeWidth="1"
              rx="1.2"
            />
          </svg>
        )}
      </div>
      {plate && (
        <div
          dir="ltr"
          className="absolute bottom-2 left-2 px-2.5 py-1 rounded-md bg-slate-950/90 border border-emerald-500/40 text-xs font-mono text-emerald-300 flex items-center gap-2"
        >
          <span className="font-bold">{plate}</span>
          {confidence > 0 && <span className="text-slate-300">{confidence.toFixed(1)}%</span>}
        </div>
      )}
    </div>
  );
}
