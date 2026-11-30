import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Wrench,
  ShieldCheck,
} from "lucide-react";
import StatusBadge from "../components/StatusBadge";
import { resolveMediaUrl, trackComplaint } from "../services/api";

const STEPS = [
  { key: "Reported", label: "Reported", icon: Clock },
  { key: "AI Verified", label: "AI Verified", icon: Cpu },
  { key: "In Progress", label: "In Progress", icon: Wrench },
  { key: "Resolved", label: "Resolved", icon: CheckCircle2 },
];

function stepIndex(status) {
  if (!status) return 0;
  const s = status.toLowerCase();
  if (s === "resolved") return 3;
  if (s === "in progress") return 2;
  if (s === "ai verified") return 1;
  return 0;
}

export default function Track() {
  const [trackingId, setTrackingId] = useState("");
  const [loading, setLoading] = useState(false);
  const [complaint, setComplaint] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!trackingId.trim()) return;
    setLoading(true);
    setComplaint(null);
    setNotFound(false);
    setError(null);

    try {
      const data = await trackComplaint(trackingId.trim());
      if (!data) {
        setNotFound(true);
      } else {
        setComplaint(data);
      }
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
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
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-swachh-heading">
            Track Your Complaint
          </h1>
          <p className="mt-2 text-swachh-body">
            Enter your tracking ID to see real-time resolution progress and Before/After proof.
          </p>
        </div>

        {/* Search bar */}
        <form onSubmit={handleSearch} className="flex gap-3 mb-10">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-swachh-body/50" />
            <input
              type="text"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder="Enter Tracking ID e.g. SWC-2026-0001"
              className="w-full rounded-xl border border-swachh-border bg-white pl-11 pr-4 py-3 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all shadow-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-swachh-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-swachh-primary/20 hover:bg-swachh-primary-hover disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Search"
            )}
          </button>
        </form>

        {/* Not found */}
        {notFound && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-800"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
            No complaint found with this tracking ID. Please check and try again.
          </motion.div>
        )}

        {/* Error */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-xl bg-red-50 border border-red-200 px-5 py-4 text-sm text-red-800"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
            {error}
          </motion.div>
        )}

        {/* Result card */}
        {complaint && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="bg-white rounded-2xl border border-swachh-border shadow-sm overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 sm:px-8 pt-7 pb-5 border-b border-swachh-border">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-swachh-body uppercase tracking-wide mb-1">
                    Tracking ID
                  </p>
                  <p className="text-lg font-display font-bold text-swachh-heading tracking-wide">
                    {complaint.tracking_id}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={complaint.status || "Pending"} />
                  {complaint.severity && (
                    <span className="inline-flex items-center rounded-full bg-swachh-accent text-swachh-primary px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                      {complaint.severity}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Progress timeline */}
            <div className="px-6 sm:px-8 py-7">
              <p className="text-xs font-semibold text-swachh-body uppercase tracking-wide mb-5">
                Progress Timeline
              </p>
              <div className="flex items-center justify-between">
                {STEPS.map((step, i) => {
                  const done = i <= currentStep;
                  const active = i === currentStep;
                  const Icon = step.icon;
                  return (
                    <div key={step.key} className="flex items-center flex-1 last:flex-none">
                      <div className="flex flex-col items-center">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${
                            done
                              ? "bg-swachh-primary border-swachh-primary text-white"
                              : "bg-white border-swachh-border text-swachh-body/40"
                          } ${active ? "ring-4 ring-swachh-primary/20" : ""}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <span
                          className={`mt-2 text-[11px] font-semibold text-center ${
                            done ? "text-swachh-primary" : "text-swachh-body/40"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                      {i < STEPS.length - 1 && (
                        <div
                          className={`flex-1 h-0.5 mx-2 rounded-full ${
                            i < currentStep ? "bg-swachh-primary" : "bg-swachh-border"
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Complaint details */}
            <div className="px-6 sm:px-8 pb-7 grid gap-4 sm:grid-cols-2 text-sm">
              {complaint.category && (
                <div>
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Category</p>
                  <p className="text-swachh-heading font-medium">{complaint.category}</p>
                </div>
              )}
              {complaint.reporter_name && (
                <div>
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Reporter</p>
                  <p className="text-swachh-heading font-medium">{complaint.reporter_name}</p>
                </div>
              )}
              {complaint.address && (
                <div>
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Address</p>
                  <p className="text-swachh-heading font-medium">{complaint.address}</p>
                </div>
              )}
              {complaint.ward && (
                <div>
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Ward</p>
                  <p className="text-swachh-heading font-medium">{complaint.ward}</p>
                </div>
              )}
              {complaint.created_at && (
                <div>
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Reported At</p>
                  <p className="text-swachh-heading font-medium">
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
                  <p className="text-xs font-semibold text-swachh-body mb-0.5">Civic Points</p>
                  <p className="text-swachh-heading font-medium">
                    {complaint.civic_points ?? 0} pts
                    {complaint.report_count ? ` · ${complaint.report_count} report(s)` : ""}
                  </p>
                </div>
              )}
            </div>

            {/* Officer Notes */}
            {complaint.admin_notes && (
              <div className="mx-6 sm:mx-8 mb-6 rounded-xl bg-[#DCFCE7]/50 border border-[#DCFCE7] px-4 py-3 text-sm">
                <p className="text-xs font-bold text-[#15803D] uppercase tracking-wide mb-1">
                  Municipal Officer Note
                </p>
                <p className="text-[#143322]">{complaint.admin_notes}</p>
              </div>
            )}

            {/* Before vs After Resolution Comparison Card */}
            {(complaint.image_url || complaint.after_image_url) && (
              <div className="px-6 sm:px-8 pb-8">
                {hasBeforeAfterProof ? (
                  <div className="rounded-2xl border border-[#DCFCE7] bg-[#F7F9F4] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-[#15803D]" />
                        <h3 className="text-sm font-display font-bold text-[#143322]">
                          Before vs. After Cleanup Proof
                        </h3>
                      </div>
                      <span className="rounded-full bg-[#DCFCE7] text-[#166534] px-3 py-0.5 text-[11px] font-bold">
                        Cleaned &amp; Verified
                      </span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="bg-white rounded-xl border border-[#E2E8F0] p-2.5">
                        <span className="inline-block rounded-full bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-[11px] font-semibold mb-2">
                          Before (Reported)
                        </span>
                        <img
                          src={resolveMediaUrl(complaint.image_url)}
                          alt="Before reported issue"
                          className="w-full rounded-lg object-cover h-52"
                        />
                      </div>
                      <div className="bg-white rounded-xl border border-[#15803D]/30 p-2.5">
                        <span className="inline-block rounded-full bg-[#DCFCE7] text-[#166534] px-2.5 py-0.5 text-[11px] font-semibold mb-2">
                          After (Cleaned &amp; Verified)
                        </span>
                        <img
                          src={resolveMediaUrl(complaint.after_image_url)}
                          alt="After cleanup verified"
                          className="w-full rounded-lg object-cover h-52"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-semibold text-swachh-body uppercase tracking-wide mb-3">
                      Evidence Photos
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {complaint.image_url && (
                        <div>
                          <p className="text-xs text-swachh-body mb-1 font-medium">
                            Before (Reported)
                          </p>
                          <img
                            src={resolveMediaUrl(complaint.image_url)}
                            alt="Before"
                            className="w-full rounded-xl border border-swachh-border object-cover max-h-56"
                          />
                        </div>
                      )}
                      {complaint.after_image_url && (
                        <div>
                          <p className="text-xs text-[#15803D] mb-1 font-semibold">
                            After (Cleaned &amp; Verified)
                          </p>
                          <img
                            src={resolveMediaUrl(complaint.after_image_url)}
                            alt="After"
                            className="w-full rounded-xl border border-[#15803D]/30 object-cover max-h-56"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </section>
  );
}
