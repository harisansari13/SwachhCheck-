import { resolveMediaUrl } from "../services/api";

/**
 * Renders an image inside a tight, aspect-ratio-preserving wrapper so
 * normalized [0..1] bounding boxes align pixel-for-pixel on both portrait and landscape photos.
 */
export default function BoundingBoxOverlay({
  src,
  alt = "Civic damage inspection",
  detections,
  boundingBoxes = [],
  className = "max-h-[360px]",
}) {
  if (!src) return null;

  const boxes =
    Array.isArray(detections) && detections.length > 0
      ? detections
      : Array.isArray(boundingBoxes)
        ? boundingBoxes
        : [];

  return (
    <div className="flex justify-center w-full rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-2.5 overflow-hidden">
      <div className="relative inline-block max-w-full">
        <img
          src={resolveMediaUrl(src)}
          alt={alt}
          className={`block w-auto h-auto max-w-full rounded-xl ${className}`}
        />

        <div className="absolute inset-0 pointer-events-none">
          {boxes.map((box, idx) => {
            const x1 = Number(box.x1_norm ?? box.x1 ?? box[0] ?? 0);
            const y1 = Number(box.y1_norm ?? box.y1 ?? box[1] ?? 0);
            const x2 = Number(box.x2_norm ?? box.x2 ?? box[2] ?? 0);
            const y2 = Number(box.y2_norm ?? box.y2 ?? box[3] ?? 0);

            const isNormalized = x2 <= 1.05 && y2 <= 1.05;
            if (!isNormalized) return null;

            const leftPct = Math.max(0, Math.min(100, x1 * 100));
            const topPct = Math.max(0, Math.min(100, y1 * 100));
            const widthPct = Math.max(2, Math.min(100 - leftPct, (x2 - x1) * 100));
            const heightPct = Math.max(2, Math.min(100 - topPct, (y2 - y1) * 100));

            const rawConf = box.confidence ?? box.conf;
            const confPct =
              rawConf != null ? `${Math.round(Number(rawConf) * 100)}%` : "";

            const labelInside = topPct < 8;

            return (
              <div
                key={idx}
                className="absolute border-2 border-[#425C49] bg-[#425C49]/12 rounded-lg shadow-xs"
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                }}
              >
                {(box.label || confPct) && (
                  <span
                    className={`absolute left-0 inline-flex items-center gap-1 rounded-full bg-[#425C49] px-2.5 py-0.5 text-[10px] font-bold text-[#FCFBF8] shadow-sm whitespace-nowrap ${
                      labelInside ? "top-1 left-1" : "-top-6"
                    }`}
                  >
                    {box.label || "Issue"} {confPct}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
