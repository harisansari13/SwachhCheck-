import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Wrench,
  ShieldCheck,
  Copy,
  RefreshCw,
  X,
  ZoomIn,
} from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import {
  getRecentTrackingIds,
  resolveMediaUrl,
  saveRecentTrackingId,
  trackComplaint,
} from "../services/api";
import { useToast } from "../components/ToastProvider";

const STEPS = [
  { key: "Reported", label: "Reported", desc: "Citizen photo & GPS logged", icon: Clock },
  { key: "AI Verified", label: "AI Verified", desc: "YOLOv8 & CLAHE inspected", icon: Cpu },
  { key: "In Progress", label: "In Progress", desc: "Municipal crew assigned", icon: Wrench },
  { key: "Resolved", label: "Resolved", desc: "Cleaned & verified on-site", icon: CheckCircle2 },
];

function stepIndex(status) {
  if (!status) return 0;
  const s = status.toLowerCase();
  if (s === "resolved") return 3;
  if (s === "in progress") return 2;
  if (s === "ai verified") return 1;
  return 0;
}

function TrackSkeleton() {
  return (
    <div className="warm-card rounded-3xl p-6 sm:p-8 space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-3 w-20 rounded bg-[#E6E2D8]" />
          <div className="h-6 w-40 rounded bg-[#E6E2D8]" />
        </div>
        <div className="h-7 w-24 rounded-full bg-[#D7E0D4]" />
      </div>
      <div className="space-y-4 py-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="h-9 w-9 rounded-full bg-[#D7E0D4]" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-32 rounded bg-[#E6E2D8]" />
              <div className="h-2.5 w-48 rounded bg-[#E6E2D8]/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Track() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [trackingId, setTrackingId] = useState(() => searchParams.get("id") || "");
  const [recentIds, setRecentIds] = useState(() => getRecentTrackingIds());
  const [loading, setLoading] = useState(false);
  const [complaint, setComplaint] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [zoomImage, setZoomImage] = useState(null);

  const performLookup = useCallback(
    async (rawId) => {
      const cleanId = (rawId || "").trim();
      if (!cleanId) return;
      setLoading(true);
      setComplaint(null);
      setNotFound(false);
      setError(null);

      try {
        const data = await trackComplaint(cleanId);
        if (!data) {
          setNotFound(true);
        } else {
          setComplaint(data);
          saveRecentTrackingId(data.tracking_id);
          setRecentIds(getRecentTrackingIds());
        }
      } catch (err) {
        setError(err.message || "Could not load complaint status");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const queryId = searchParams.get("id");
    if (queryId) {
      setTrackingId(queryId);
      performLookup(queryId);
    }
  }, [searchParams, performLookup]);

  const handleSearch = (e) => {
    e.preventDefault();
    const clean = trackingId.trim();
    if (!clean) return;
    setSearchParams({ id: clean });
    performLookup(clean);
  };

  const handleChipClick = (id) => {
    setTrackingId(id);
    setSearchParams({ id });
    performLookup(id);
  };

  const handleCopyId = async () => {
    if (!complaint?.tracking_id) return;
    try {
      await navigator.clipboard.writeText(complaint.tracking_id);
      toast.success(`Copied ${complaint.tracking_id} to clipboard!`);
    } catch {
      toast.error("Failed to copy tracking ID.");
    }
  };

  const currentStep = complaint ? stepIndex(complaint.status) : 0;
  const hasBeforeAfterProof =
    complaint &&
    complaint.status === "Resolved" &&
    Boolean(complaint.image_url) &&
    Boolean(complaint.after_image_url);

  return (
    <section className="py-10 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#242723]">
            Track Your Complaint
          </h1>
          <p className="mt-2 text-[#5F645D]">
            Enter your tracking ID to view live resolution progress and Before/After cleanup proof.
          </p>
        </div>

        {/* Search bar */}
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5F645D]/70" />
            <input
              type="text"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder="Enter Tracking ID e.g. SWC-2026-0001"
              className="w-full rounded-full border border-[#E6E2D8] bg-[#FCFBF8] pl-11 pr-4 py-3 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all shadow-xs"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] px-7 py-3 text-sm font-semibold text-white shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Track Status"}
          </button>
        </form>

        {/* Recent Tracking IDs Chips */}
        {recentIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-8">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5F645D]">
              Recent IDs:
            </span>
            {recentIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleChipClick(id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  complaint?.tracking_id === id
                    ? "bg-[#425C49] text-white"
                    : "bg-[#D7E0D4] text-[#242723] hover:bg-[#C5D0C2]"
                }`}
              >
                {id}
              </button>
            ))}
          </div>
        )}

        {/* Skeleton Loader */}
        {loading && <TrackSkeleton />}

        {/* Not found */}
        {!loading && notFound && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-900"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            No complaint found with this tracking ID. Please double-check and try again.
          </motion.div>
        )}

        {/* Error with Retry */}
        {!loading && error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 border border-rose-200 px-5 py-4 text-sm text-rose-800"
          >
            <span className="inline-flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => performLookup(trackingId)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-rose-200 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </motion.div>
        )}

        {/* Result card */}
        {!loading && complaint && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="warm-card rounded-3xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 sm:px-8 pt-7 pb-5 border-b border-[#E6E2D8]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#5F645D] uppercase tracking-wider mb-1">
                    Tracking ID
                  </p>
                  <div className="flex items-center gap-2.5">
                    <p className="text-xl font-display font-extrabold text-[#242723] tracking-wide">
                      {complaint.tracking_id}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] hover:bg-[#D7E0D4] px-2.5 py-1 text-[11px] font-semibold text-[#425C49] transition-colors cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      Copy ID
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={complaint.status || "Pending"} />
                  {complaint.severity && (
                    <span className="inline-flex items-center rounded-full bg-[#D7E0D4] text-[#242723] px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                      {complaint.severity}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Vertical Status Timeline */}
            <div className="px-6 sm:px-8 py-7 border-b border-[#E6E2D8]">
              <p className="text-xs font-semibold text-[#5F645D] uppercase tracking-wider mb-5">
                Resolution Timeline
              </p>
              <div className="space-y-4">
                {STEPS.map((step, i) => {
                  const done = i <= currentStep;
                  const active = i === currentStep;
                  const Icon = step.icon;
                  return (
                    <div key={step.key} className="relative flex items-start gap-4">
                      {i < STEPS.length - 1 && (
                        <span
                          className={`absolute left-[17px] top-9 h-7 w-0.5 ${
                            i < currentStep ? "bg-[#425C49]" : "bg-[#E6E2D8]"
                          }`}
                        />
                      )}
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          done
                            ? "bg-[#425C49] border-[#425C49] text-white"
                            : "bg-[#F5F3EE] border-[#E6E2D8] text-[#5F645D]/50"
                        } ${active ? "ring-4 ring-[#D7E0D4]" : ""}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="pt-0.5">
                        <p
                          className={`text-sm font-bold ${
                            done ? "text-[#242723]" : "text-[#5F645D]/60"
                          }`}
                        >
                          {step.label}
                        </p>
                        <p className="text-xs text-[#5F645D]">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Complaint details */}
            <div className="px-6 sm:px-8 py-6 grid gap-4 sm:grid-cols-2 text-sm">
              {complaint.category && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Category</p>
                  <p className="text-[#242723] font-semibold">{complaint.category}</p>
                </div>
              )}
              {complaint.reporter_name && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Reporter</p>
                  <p className="text-[#242723] font-semibold">{complaint.reporter_name}</p>
                </div>
              )}
              {complaint.address && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Address</p>
                  <p className="text-[#242723] font-medium">{complaint.address}</p>
                </div>
              )}
              {complaint.ward && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Ward</p>
                  <p className="text-[#242723] font-semibold">{complaint.ward}</p>
                </div>
              )}
              {complaint.created_at && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Reported At</p>
                  <p className="text-[#242723] font-medium">
                    {new Date(complaint.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              )}
              {(complaint.report_count != null || complaint.civic_points != null) && (
                <div>
                  <p className="text-xs font-semibold text-[#5F645D] mb-0.5">Civic Impact</p>
                  <p className="text-[#242723] font-semibold">
                    {complaint.civic_points ?? 0} pts
                    {complaint.report_count ? ` · ${complaint.report_count} report(s)` : ""}
                  </p>
                </div>
              )}
            </div>

            {/* Officer Notes */}
            {complaint.admin_notes && (
              <div className="mx-6 sm:mx-8 mb-6 rounded-2xl bg-[#D7E0D4]/55 border border-[#C5D0C2] px-4 py-3 text-sm">
                <p className="text-[11px] font-bold text-[#425C49] uppercase tracking-wider mb-1">
                  Municipal Officer Note
                </p>
                <p className="text-[#242723]">{complaint.admin_notes}</p>
              </div>
            )}

            {/* Before vs After Resolution Comparison Card (with Click-to-Zoom) */}
            {(complaint.image_url || complaint.after_image_url) && (
              <div className="px-6 sm:px-8 pb-8">
                <div className="rounded-3xl border border-[#E6E2D8] bg-[#F5F3EE] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-[#425C49]" />
                      <h3 className="text-sm font-display font-bold text-[#242723]">
                        {hasBeforeAfterProof
                          ? "Before vs. After Cleanup Proof"
                          : "Evidence Photo"}
                      </h3>
                    </div>
                    {hasBeforeAfterProof && (
                      <span className="rounded-full bg-[#D7E0D4] text-[#2E4735] px-3 py-0.5 text-[11px] font-bold">
                        Cleaned &amp; Verified
                      </span>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {complaint.image_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({
                            src: resolveMediaUrl(complaint.image_url),
                            title: "Before (Reported)",
                          })
                        }
                        className="group relative bg-[#FCFBF8] rounded-2xl border border-[#E6E2D8] p-2.5 text-left cursor-zoom-in"
                      >
                        <span className="inline-block rounded-full bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-[11px] font-semibold mb-2">
                          Before (Reported)
                        </span>
                        <div className="relative overflow-hidden rounded-xl">
                          <img
                            src={resolveMediaUrl(complaint.image_url)}
                            alt="Before reported issue"
                            className="w-full object-cover h-52 group-hover:scale-[1.02] transition-transform"
                          />
                          <span className="absolute bottom-2 right-2 rounded-full bg-[#FCFBF8]/90 p-1.5 text-[#242723] shadow-sm">
                            <ZoomIn className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    )}

                    {complaint.after_image_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({
                            src: resolveMediaUrl(complaint.after_image_url),
                            title: "After (Cleaned & Verified)",
                          })
                        }
                        className="group relative bg-[#FCFBF8] rounded-2xl border border-[#425C49]/35 p-2.5 text-left cursor-zoom-in"
                      >
                        <span className="inline-block rounded-full bg-[#D7E0D4] text-[#2E4735] px-2.5 py-0.5 text-[11px] font-semibold mb-2">
                          After (Cleaned &amp; Verified)
                        </span>
                        <div className="relative overflow-hidden rounded-xl">
                          <img
                            src={resolveMediaUrl(complaint.after_image_url)}
                            alt="After cleanup verified"
                            className="w-full object-cover h-52 group-hover:scale-[1.02] transition-transform"
                          />
                          <span className="absolute bottom-2 right-2 rounded-full bg-[#FCFBF8]/90 p-1.5 text-[#425C49] shadow-sm">
                            <ZoomIn className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Click-to-Zoom Lightbox */}
      <AnimatePresence>
        {zoomImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomImage(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-[#242723]/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full bg-[#FCFBF8] rounded-3xl border border-[#E6E2D8] p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3 px-1">
                <p className="text-sm font-display font-bold text-[#242723]">
                  {zoomImage.title}
                </p>
                <button
                  type="button"
                  onClick={() => setZoomImage(null)}
                  className="rounded-full border border-[#E6E2D8] p-1.5 text-[#5F645D] hover:bg-[#F5F3EE] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img
                src={zoomImage.src}
                alt={zoomImage.title}
                className="max-h-[75vh] w-full object-contain rounded-2xl bg-[#F5F3EE]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
