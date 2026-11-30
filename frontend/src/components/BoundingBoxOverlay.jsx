import { resolveMediaUrl } from "../services/api";

/**
 * Renders an image with responsive normalized [0..1] YOLOv8 bounding box overlays.
 */
export default function BoundingBoxOverlay({
  src,
  alt = "Civic damage inspection",
  boundingBoxes = [],
  className = "max-h-72",
}) {
  if (!src) return null;

  return (
    <div className="relative inline-block w-full overflow-hidden rounded-xl bg-slate-100 border border-swachh-border">
      <div className="relative w-full">
        <img
          src={resolveMediaUrl(src)}
          alt={alt}
          className={`w-full object-contain mx-auto block ${className}`}
        />

        {Array.isArray(boundingBoxes) &&
          boundingBoxes.map((box, idx) => {
            const x1 = Number(box.x1 ?? box[0] ?? 0);
            const y1 = Number(box.y1 ?? box[1] ?? 0);
            const x2 = Number(box.x2 ?? box[2] ?? 0);
            const y2 = Number(box.y2 ?? box[3] ?? 0);

            // Handle both normalized [0..1] and fallback pixel boxes safely
            const isNormalized = x2 <= 1.05 && y2 <= 1.05;
            if (!isNormalized) return null;

            const leftPct = Math.max(0, Math.min(100, x1 * 100));
            const topPct = Math.max(0, Math.min(100, y1 * 100));
            const widthPct = Math.max(2, Math.min(100 - leftPct, (x2 - x1) * 100));
            const heightPct = Math.max(2, Math.min(100 - topPct, (y2 - y1) * 100));

            const confPct =
              box.conf != null ? `${Math.round(Number(box.conf) * 100)}%` : "";

            return (
              <div
                key={idx}
                className="absolute border-2 border-[#15803D] bg-[#15803D]/10 rounded-md pointer-events-none"
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                }}
              >
                {(box.label || confPct) && (
                  <span className="absolute -top-6 left-0 inline-flex items-center gap-1 rounded-md bg-[#15803D] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm whitespace-nowrap">
                    {box.label || "Issue"} {confPct}
                  </span>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
