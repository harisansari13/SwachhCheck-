import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import imageCompression from "browser-image-compression";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Droplets,
  Filter,
  Flame,
  Home,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Wrench,
  X,
  ZoomIn,
} from "lucide-react";
import {
  adminLogin,
  clearAuthToken,
  exportComplaintsCsv,
  fetchAnalyticsSummary,
  fetchComplaints,
  fetchTaxAdminSummary,
  getAuthToken,
  resolveMediaUrl,
  seedDemoComplaints,
  setAuthToken,
  updateComplaintStatus,
  verifyAdminToken,
} from "../services/api";
import StatusBadge from "../components/StatusBadge";
import BoundingBoxOverlay from "../components/BoundingBoxOverlay";
import { AdminLiveMap } from "../components/CivicMap";
import AnalyticsCharts from "../components/AnalyticsCharts";
import { useToast } from "../components/ToastProvider";

const SEVERITY_BADGE = {
  Low: "bg-[#D7E0D4] text-[#2E4735]",
  Medium: "bg-[#FEF3C7] text-[#92400E]",
  High: "bg-[#FEE2E2] text-[#991B1B]",
};

function KPICard({ icon: Icon, label, value, badgeText, badgeClass, loading }) {
  return (
    <div className="warm-card rounded-3xl p-5 hover:shadow-md transition-shadow print-surface">
      <div className="flex items-center justify-between mb-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D7E0D4]">
          <Icon className="h-5 w-5 text-[#425C49]" />
        </div>
        {badgeText && (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
            {badgeText}
          </span>
        )}
      </div>
      {loading ? (
        <div className="h-8 w-20 rounded-xl bg-[#E6E2D8]/80 animate-pulse" />
      ) : (
        <p className="text-2xl sm:text-3xl font-display font-extrabold text-[#242723]">
          {value}
        </p>
      )}
      <p className="text-xs font-medium text-[#5F645D] mt-1">{label}</p>
    </div>
  );
}

function PriorityBadges({ complaint }) {
  const count = complaint.report_count ?? 1;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {count > 1 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-[#92400E] whitespace-nowrap">
          <Flame className="h-3 w-3 text-[#CC6F42]" />
          {count}x Reported
        </span>
      )}
      {complaint.is_sla_breached && (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold text-rose-800 whitespace-nowrap">
          <AlertOctagon className="h-3 w-3 text-rose-600" />
          SLA Overdue
        </span>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   ADMIN LOGIN CARD
   ═══════════════════════════════════════════════════════════════════════════ */

function AdminLoginCard({ onSuccess }) {
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleDemoFill = () => {
    setUsername("admin");
    setPassword("SwachhAdmin@2026");
    setError(null);
    toast.info("Demo officer credentials filled.");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminLogin(username.trim(), password);
      setAuthToken(data.access_token);
      toast.success(`Signed in as ${username.trim()}`);
      onSuccess(data.access_token, username.trim());
    } catch (err) {
      const msg = err.message || "Invalid officer credentials";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-16 sm:py-24 px-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mx-auto max-w-md warm-card rounded-3xl shadow-xl p-7 sm:p-9"
      >
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#D7E0D4] mb-4">
            <ShieldCheck className="h-7 w-7 text-[#425C49]" />
          </div>
          <h1 className="text-2xl font-display font-extrabold text-[#242723]">
            Admin Command Center
          </h1>
          <p className="text-sm text-[#5F645D] mt-1">
            Municipal Officer Portal — Verify &amp; resolve civic issues
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5F645D] mb-1">
              Officer Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Enter officer username"
              className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5F645D] mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter password"
              className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49]"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3 text-sm shadow-md disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Authenticating…
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Sign In to Command Center
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDemoFill}
            className="w-full flex items-center justify-center gap-2 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] hover:bg-[#D7E0D4] text-[#425C49] font-semibold py-2.5 text-xs transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Demo Officer Login (Quick-Fill)
          </button>
        </form>
      </motion.div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE-OVER RESOLUTION DRAWER (with Click-to-Zoom + Friendly Resolve Confirm)
   ═══════════════════════════════════════════════════════════════════════════ */

function ResolutionDrawer({ complaint, token, onClose, onUpdated, onZoomImage }) {
  const toast = useToast();
  const [status, setStatus] = useState(complaint?.status || "Pending");
  const [adminNotes, setAdminNotes] = useState(complaint?.admin_notes || "");
  const [afterFile, setAfterFile] = useState(null);
  const [afterPreview, setAfterPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmResolveNoPhoto, setConfirmResolveNoPhoto] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const afterInputRef = useRef();

  useEffect(() => {
    if (complaint) {
      setStatus(complaint.status || "Pending");
      setAdminNotes(complaint.admin_notes || "");
      setAfterFile(null);
      setAfterPreview(null);
      setConfirmResolveNoPhoto(false);
      setError(null);
    }
  }, [complaint]);

  if (!complaint) return null;

  const handleAfterFile = async (file) => {
    if (!file) return;
    setConfirmResolveNoPhoto(false);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1.2,
        maxWidthOrHeight: 1400,
        useWebWorker: true,
      });
      setAfterFile(compressed);
      setAfterPreview(URL.createObjectURL(compressed));
      setStatus("Resolved");
    } catch {
      setAfterFile(file);
      setAfterPreview(URL.createObjectURL(file));
      setStatus("Resolved");
    }
  };

  const executeSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateComplaintStatus(
        complaint.id,
        {
          status,
          admin_notes: adminNotes,
          after_image: afterFile,
        },
        token
      );
      toast.success(`${updated.tracking_id} updated to ${updated.status}`);
      onUpdated(updated);
      onClose();
    } catch (err) {
      const msg = err.message || "Failed to update complaint";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    const hasAfterPhoto = Boolean(afterFile || complaint.after_image_url);
    if (status === "Resolved" && !hasAfterPhoto && !confirmResolveNoPhoto) {
      setConfirmResolveNoPhoto(true);
      return;
    }
    await executeSave();
  };

  const confPct =
    complaint.confidence != null ? `${Math.round(complaint.confidence * 100)}%` : "N/A";
  const sevClass = SEVERITY_BADGE[complaint.severity] || SEVERITY_BADGE.Medium;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end no-print">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#242723]/35 backdrop-blur-xs"
        />

        <motion.aside
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          className="relative z-10 w-full max-w-lg bg-[#FCFBF8] h-full overflow-y-auto shadow-2xl border-l border-[#E6E2D8] flex flex-col"
        >
          <div className="sticky top-0 z-20 flex items-center justify-between bg-[#FCFBF8]/95 backdrop-blur-md border-b border-[#E6E2D8] px-6 py-4">
            <div>
              <p className="text-[11px] font-semibold text-[#5F645D] uppercase tracking-wider">
                Issue Inspection
              </p>
              <h2 className="text-lg font-display font-extrabold text-[#242723]">
                {complaint.tracking_id}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#E6E2D8] p-2 text-[#5F645D] hover:bg-[#F5F3EE] cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-6 space-y-6 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={complaint.status} />
              <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${sevClass}`}>
                {complaint.severity || "Medium"} Severity
              </span>
              <span className="rounded-full bg-[#D7E0D4] text-[#242723] px-3 py-1 text-xs font-semibold">
                {complaint.category} · AI {confPct}
              </span>
              <span className="rounded-full bg-[#F5F3EE] border border-[#E6E2D8] text-[#5F645D] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#425C49]" />
                {complaint.report_count ?? 1} report(s)
              </span>
              <PriorityBadges complaint={complaint} />
            </div>

            {/* Citizen Photo + AI Bounding Boxes + Zoom */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-[#5F645D] uppercase tracking-wider">
                  Citizen Photo (AI Bounding Boxes)
                </p>
                {complaint.image_url && (
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: resolveMediaUrl(complaint.image_url),
                        title: `${complaint.tracking_id} — Citizen Photo`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5F3EE] border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-semibold text-[#425C49] hover:bg-[#D7E0D4] cursor-pointer"
                  >
                    <ZoomIn className="h-3 w-3" />
                    Zoom
                  </button>
                )}
              </div>
              {complaint.image_url ? (
                <BoundingBoxOverlay
                  src={complaint.image_url}
                  alt={complaint.category}
                  boundingBoxes={complaint.bounding_boxes || []}
                  className="max-h-64"
                />
              ) : (
                <div className="rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] p-6 text-center text-xs text-[#5F645D]">
                  No citizen image attached.
                </div>
              )}
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 text-xs">
              <div>
                <p className="text-[#5F645D] font-medium">Reporter</p>
                <p className="font-semibold text-[#242723] mt-0.5">
                  {complaint.reporter_name}
                  {complaint.reporter_phone ? ` (${complaint.reporter_phone})` : ""}
                </p>
              </div>
              <div>
                <p className="text-[#5F645D] font-medium">Ward</p>
                <p className="font-semibold text-[#242723] mt-0.5">
                  {complaint.ward || "Not specified"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[#5F645D] font-medium">GPS Coordinates</p>
                <p className="font-mono font-semibold text-[#242723] mt-0.5">
                  {Number(complaint.latitude).toFixed(6)}, {Number(complaint.longitude).toFixed(6)}
                </p>
              </div>
              {complaint.address && (
                <div className="col-span-2">
                  <p className="text-[#5F645D] font-medium">Address</p>
                  <p className="font-semibold text-[#242723] mt-0.5">{complaint.address}</p>
                </div>
              )}
              {complaint.landmark_notes && (
                <div className="col-span-2">
                  <p className="text-[#5F645D] font-medium">Landmark / Citizen Notes</p>
                  <p className="text-[#242723] mt-0.5">{complaint.landmark_notes}</p>
                </div>
              )}
            </div>

            {/* Status Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#5F645D] mb-1.5">
                Update Resolution Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setConfirmResolveNoPhoto(false);
                }}
                className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm font-medium text-[#242723] focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49]"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            {/* Admin Notes */}
            <div>
              <label className="block text-xs font-semibold text-[#5F645D] mb-1.5">
                Municipal Officer Notes
              </label>
              <textarea
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="e.g., Field crew dispatched, pothole patched & surface leveled."
                className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] resize-none"
              />
            </div>

            {/* Upload After-Resolution Photo Dropzone */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#5F645D]">
                  After-Resolution Photo (Proof of Cleanup)
                </label>
                {(afterPreview || complaint.after_image_url) && (
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: afterPreview || resolveMediaUrl(complaint.after_image_url),
                        title: `${complaint.tracking_id} — After Cleanup Proof`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5F3EE] border border-[#E6E2D8] px-2.5 py-0.5 text-[11px] font-semibold text-[#425C49] hover:bg-[#D7E0D4] cursor-pointer"
                  >
                    <ZoomIn className="h-3 w-3" />
                    Zoom
                  </button>
                )}
              </div>
              <div
                onClick={() => afterInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleAfterFile(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? "border-[#425C49] bg-[#D7E0D4]/45"
                    : "border-[#C5D0C2] bg-[#F5F3EE]/60 hover:border-[#425C49] hover:bg-[#D7E0D4]/25"
                }`}
              >
                {afterPreview || complaint.after_image_url ? (
                  <div className="space-y-2">
                    <img
                      src={afterPreview || resolveMediaUrl(complaint.after_image_url)}
                      alt="After resolution proof"
                      className="max-h-48 w-full object-cover rounded-xl border border-[#E6E2D8]"
                    />
                    <p className="text-xs font-semibold text-[#425C49]">
                      {afterPreview
                        ? "New cleanup photo ready to upload"
                        : "Existing resolution proof (click to replace)"}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Upload className="h-7 w-7 text-[#425C49]" />
                    <p className="text-xs font-medium text-[#5F645D]">
                      Drag &amp; drop after-cleanup photo, or{" "}
                      <span className="text-[#425C49] font-semibold underline">browse</span>
                    </p>
                  </div>
                )}
                <input
                  ref={afterInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleAfterFile(e.target.files?.[0])}
                  className="hidden"
                />
              </div>
            </div>

            {/* Friendly confirmation if Resolved without after-photo */}
            {confirmResolveNoPhoto && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    You are marking this issue <strong>Resolved</strong> without an After-Resolution
                    cleanup photo. Citizens appreciate visual proof—would you like to upload one first?
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => afterInputRef.current?.click()}
                    className="rounded-full bg-[#425C49] hover:bg-[#354C3B] text-white px-4 py-1.5 font-semibold cursor-pointer"
                  >
                    Upload Photo First
                  </button>
                  <button
                    type="button"
                    onClick={executeSave}
                    disabled={saving}
                    className="rounded-full border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 px-4 py-1.5 font-semibold cursor-pointer"
                  >
                    Confirm Resolve Anyway
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3 text-sm shadow-md disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Changes…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save &amp; Update Issue
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#E6E2D8] bg-white hover:bg-[#F5F3EE] text-[#5F645D] font-semibold px-5 py-3 text-sm transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </motion.aside>
      </div>
    </AnimatePresence>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN ADMIN COMMAND CENTER PAGE
   ═══════════════════════════════════════════════════════════════════════════ */

export default function Admin() {
  const toast = useToast();
  const [token, setToken] = useState(() => getAuthToken());
  const [officer, setOfficer] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getAuthToken()));

  const [complaints, setComplaints] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [taxSummary, setTaxSummary] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [zoomImage, setZoomImage] = useState(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedComplaint, setSelectedComplaint] = useState(null);

  useEffect(() => {
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    verifyAdminToken(token)
      .then((profile) => setOfficer(profile.username))
      .catch(() => {
        clearAuthToken();
        setToken(null);
        setOfficer(null);
      })
      .finally(() => setCheckingAuth(false));
  }, [token]);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [list, summary, taxStats] = await Promise.all([
        fetchComplaints(overdueOnly ? { overdue_only: true } : {}),
        fetchAnalyticsSummary(),
        fetchTaxAdminSummary(token).catch(() => null),
      ]);
      setComplaints(list);
      setAnalytics(summary);
      if (taxStats) setTaxSummary(taxStats);
    } catch (err) {
      setLoadError(err.message || "Failed to load municipal dashboard");
    } finally {
      setLoadingData(false);
    }
  }, [overdueOnly, token]);

  useEffect(() => {
    if (token && officer) {
      loadDashboardData();
    }
  }, [token, officer, loadDashboardData]);

  const handleLogout = () => {
    clearAuthToken();
    setToken(null);
    setOfficer(null);
    toast.info("Signed out of Admin Command Center.");
  };

  const handleUpdatedComplaint = (updated) => {
    setComplaints((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    fetchAnalyticsSummary().then(setAnalytics).catch(() => {});
  };

  const handleExportCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      await exportComplaintsCsv(
        {
          status: statusFilter,
          category: categoryFilter,
          ward: wardFilter,
          overdue_only: overdueOnly,
        },
        token
      );
      toast.success("Municipal CSV report downloaded!");
    } catch (err) {
      toast.error(err.message || "CSV export failed");
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleSeedDemo = async () => {
    if (seedingDemo) return;
    setSeedingDemo(true);
    try {
      const res = await seedDemoComplaints(token);
      toast.success(res.message || "Demo civic issues loaded!");
      await loadDashboardData();
    } catch (err) {
      toast.error(err.message || "Failed to load demo data");
    } finally {
      setSeedingDemo(false);
    }
  };

  const uniqueCategories = useMemo(
    () => [...new Set(complaints.map((c) => c.category).filter(Boolean))],
    [complaints]
  );

  const uniqueWards = useMemo(
    () => [...new Set(complaints.map((c) => c.ward).filter(Boolean))],
    [complaints]
  );

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (categoryFilter && c.category !== categoryFilter) return false;
      if (wardFilter && c.ward !== wardFilter) return false;
      if (overdueOnly && !c.is_sla_breached) return false;
      if (q) {
        const hay = `${c.tracking_id} ${c.category} ${c.address || ""} ${c.ward || ""} ${c.reporter_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, statusFilter, categoryFilter, wardFilter, overdueOnly, searchQuery]);

  if (checkingAuth) {
    return (
      <div className="py-24 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-[#425C49] animate-spin" />
      </div>
    );
  }

  if (!token || !officer) {
    return (
      <AdminLoginCard
        onSuccess={(newToken, username) => {
          setToken(newToken);
          setOfficer(username);
        }}
      />
    );
  }

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Printable Municipal Summary Header */}
        <div className="hidden print-only border-b-2 border-[#425C49] pb-4 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[#242723]">
                SwachhCheck — Municipal Civic Action Report
              </h1>
              <p className="text-xs text-[#5F645D] mt-1">
                Generated by Officer: {officer} ·{" "}
                {new Date().toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            </div>
            <div className="text-right text-xs text-[#5F645D]">
              <p>
                Filters: {statusFilter || "All Statuses"} · {categoryFilter || "All Categories"} ·{" "}
                {wardFilter || "All Wards"}
                {overdueOnly ? " · SLA Overdue Only" : ""}
              </p>
              <p className="font-semibold text-[#242723] mt-0.5">
                Showing {filteredComplaints.length} complaint(s)
              </p>
            </div>
          </div>
        </div>

        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 no-print">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#D7E0D4] px-3.5 py-1 text-xs font-semibold text-[#242723] mb-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#425C49]" />
              Municipal Officer: {officer}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#242723]">
              Admin Command Center
            </h1>
            <p className="text-sm text-[#5F645D] mt-0.5">
              Live civic damage GIS map, SLA escalation queue &amp; municipal analytics
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadDashboardData}
              disabled={loadingData}
              className="inline-flex items-center gap-2 rounded-full border border-[#E6E2D8] bg-[#FCFBF8] hover:bg-[#D7E0D4]/50 px-4 py-2 text-xs font-semibold text-[#242723] shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#425C49] ${loadingData ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-full border border-[#E6E2D8] bg-[#FCFBF8] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 px-4 py-2 text-xs font-semibold text-[#5F645D] shadow-xs transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Load Error Banner with Inline Retry */}
        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 border border-rose-200 px-5 py-3.5 text-sm text-rose-800 no-print">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {loadError}
            </span>
            <button
              type="button"
              onClick={loadDashboardData}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-rose-200 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Top KPI Row */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <KPICard
            icon={Activity}
            label="Total Civic Issues"
            value={analytics?.total_complaints ?? complaints.length}
            badgeText={`${analytics?.high_severity ?? 0} High Severity`}
            badgeClass="bg-[#FEE2E2] text-[#991B1B]"
            loading={loadingData && !analytics}
          />
          <KPICard
            icon={Clock}
            label="Pending Action"
            value={analytics?.pending ?? 0}
            badgeText={
              analytics?.sla_breached_count
                ? `${analytics.sla_breached_count} SLA Overdue`
                : "Needs Dispatch"
            }
            badgeClass={
              analytics?.sla_breached_count
                ? "bg-rose-100 text-rose-800"
                : "bg-[#FEF3C7] text-[#92400E]"
            }
            loading={loadingData && !analytics}
          />
          <KPICard
            icon={Wrench}
            label="In Progress"
            value={analytics?.in_progress ?? 0}
            badgeText="Field Active"
            badgeClass="bg-[#E2E8F0] text-[#334155]"
            loading={loadingData && !analytics}
          />
          <KPICard
            icon={CheckCircle2}
            label="Resolved Rate"
            value={`${analytics?.resolved_rate ?? 0}%`}
            badgeText={
              analytics?.avg_resolution_hours
                ? `Avg ${analytics.avg_resolution_hours}h`
                : `${analytics?.resolved ?? 0} Resolved`
            }
            badgeClass="bg-[#D7E0D4] text-[#2E4735]"
            loading={loadingData && !analytics}
          />
        </div>

        {/* Visual Analytics Charts */}
        <AnalyticsCharts
          categoryBreakdown={analytics?.category_breakdown || []}
          wardResolutionBreakdown={analytics?.ward_resolution_breakdown || []}
          activeCategoryFilter={categoryFilter}
          onToggleCategory={(cat) => setCategoryFilter(cat)}
        />

        {/* Municipal Tax Collection Summary Strip (Ghar Patti & Nul Patti) */}
        <div className="warm-card rounded-3xl p-6 space-y-5 print-surface">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-display font-bold text-[#242723] flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                  <Landmark className="h-4 w-4 text-[#425C49]" />
                </span>
                Municipal Tax Collection Summary (Ghar Patti &amp; Nul Patti)
              </h2>
              <p className="text-xs text-[#5F645D] mt-1">
                Real-time property &amp; water supply revenue collected via online portal
              </p>
            </div>
            <span className="rounded-full bg-[#D7E0D4] px-3.5 py-1 text-xs font-bold text-[#242723]">
              {taxSummary?.total_receipts ?? 0} Verified Receipt(s)
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4">
              <p className="text-xs font-semibold text-[#5F645D] flex items-center gap-1.5">
                <Home className="h-3.5 w-3.5 text-[#425C49]" />
                Ghar Patti Collected
              </p>
              <p className="text-2xl font-display font-extrabold text-[#242723] mt-1">
                ₹{Number(taxSummary?.ghar_patti_collected || 0).toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4">
              <p className="text-xs font-semibold text-[#5F645D] flex items-center gap-1.5">
                <Droplets className="h-3.5 w-3.5 text-[#425C49]" />
                Nul Patti Collected
              </p>
              <p className="text-2xl font-display font-extrabold text-[#425C49] mt-1">
                ₹{Number(taxSummary?.nul_patti_collected || 0).toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4">
              <p className="text-xs font-semibold text-[#5F645D]">
                Pending Municipal Dues
              </p>
              <p className="text-2xl font-display font-extrabold text-[#CC6F42] mt-1">
                ₹{Number(taxSummary?.pending_municipal_dues || 0).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          {taxSummary?.recent_payments?.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#E6E2D8]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F3EE] border-b border-[#E6E2D8] text-[10px] font-bold uppercase tracking-wider text-[#5F645D]">
                    <th className="py-2.5 px-4">Receipt No</th>
                    <th className="py-2.5 px-3">Property ID</th>
                    <th className="py-2.5 px-3">Tax Type</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8] bg-[#FCFBF8]">
                  {taxSummary.recent_payments.slice(0, 5).map((p) => (
                    <tr key={p.receipt_no}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#242723]">
                        {p.receipt_no}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#5F645D]">
                        {p.property_id}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#425C49]">
                        {p.tax_type}
                      </td>
                      <td className="py-2.5 px-3 text-[#5F645D]">{p.payment_method}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-[#242723]">
                        ₹{Number(p.total_amount || 0).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Interactive Live Map Card */}
        <div className="warm-card rounded-3xl p-5 sm:p-6 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-display font-bold text-[#242723] flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                  <MapPin className="h-4 w-4 text-[#425C49]" />
                </span>
                Interactive Live Complaint Map
              </h2>
              <p className="text-xs text-[#5F645D] mt-1">
                Click any pin to inspect AI detection details and open resolution controls
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#5F645D]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E08355]" />
                Pending / Priority
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                In Progress
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#425C49]" />
                Resolved
              </span>
            </div>
          </div>

          <AdminLiveMap
            complaints={filteredComplaints}
            onSelectComplaint={(c) => setSelectedComplaint(c)}
          />
        </div>

        {/* Filterable Complaint Queue Table + Municipal Export & Demo Toolbar */}
        <div className="warm-card rounded-3xl overflow-hidden print-surface">
          <div className="p-5 sm:p-6 border-b border-[#E6E2D8] space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-display font-bold text-[#242723] flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                  <Filter className="h-4 w-4 text-[#425C49]" />
                </span>
                Complaint Queue ({filteredComplaints.length})
              </h2>

              {/* Municipal Export & Demo Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSeedDemo}
                  disabled={seedingDemo}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] hover:bg-[#D7E0D4] text-[#425C49] px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {seedingDemo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Database className="h-3.5 w-3.5" />
                  )}
                  Load Demo Data
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={exportingCsv}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white px-4 py-2 text-xs font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {exportingCsv ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2D8] bg-[#FCFBF8] hover:bg-[#D7E0D4]/60 text-[#242723] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#425C49]" />
                  Print / Save PDF
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="h-3.5 w-3.5 text-[#5F645D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, address..."
                  className="w-full rounded-full border border-[#E6E2D8] bg-[#F5F3EE] pl-9 pr-3.5 py-2 text-xs text-[#242723] focus:outline-none focus:ring-2 focus:ring-[#425C49]/25"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-full border border-[#E6E2D8] bg-[#F5F3EE] px-3.5 py-2 text-xs font-medium text-[#242723]"
              >
                <option value="">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Rejected">Rejected</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-full border border-[#E6E2D8] bg-[#F5F3EE] px-3.5 py-2 text-xs font-medium text-[#242723]"
              >
                <option value="">All Categories</option>
                {uniqueCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className="rounded-full border border-[#E6E2D8] bg-[#F5F3EE] px-3.5 py-2 text-xs font-medium text-[#242723]"
              >
                <option value="">All Wards</option>
                {uniqueWards.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOverdueOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  overdueOnly
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-[#F5F3EE] text-[#5F645D] border-[#E6E2D8] hover:bg-rose-50 hover:text-rose-700"
                }`}
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                SLA Overdue (&gt;48h)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F3EE] border-b border-[#E6E2D8] text-[11px] font-semibold uppercase tracking-wider text-[#5F645D]">
                  <th className="py-3.5 px-5">Tracking ID</th>
                  <th className="py-3.5 px-4">Issue</th>
                  <th className="py-3.5 px-4">Location / Ward</th>
                  <th className="py-3.5 px-4">Severity &amp; Priority</th>
                  <th className="py-3.5 px-4">AI Conf.</th>
                  <th className="py-3.5 px-4">Reports</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D8] text-sm">
                {loadingData && complaints.length === 0
                  ? [1, 2, 3, 4].map((row) => (
                      <tr key={row} className="animate-pulse">
                        <td colSpan={8} className="py-4 px-5">
                          <div className="h-6 w-full rounded-xl bg-[#E6E2D8]/60" />
                        </td>
                      </tr>
                    ))
                  : filteredComplaints.map((c) => {
                      const sevClass = SEVERITY_BADGE[c.severity] || SEVERITY_BADGE.Medium;
                      const confPct =
                        c.confidence != null ? `${Math.round(c.confidence * 100)}%` : "—";
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedComplaint(c)}
                          className="hover:bg-[#F5F3EE]/80 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5 font-mono text-xs font-bold text-[#242723] whitespace-nowrap">
                            {c.tracking_id}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              {c.image_url && (
                                <img
                                  src={resolveMediaUrl(c.image_url)}
                                  alt={c.category}
                                  className="h-9 w-9 rounded-xl object-cover border border-[#E6E2D8] shrink-0 no-print"
                                />
                              )}
                              <div>
                                <p className="font-semibold text-[#242723] text-xs sm:text-sm">
                                  {c.category}
                                </p>
                                <p className="text-[11px] text-[#5F645D]">
                                  {c.reporter_name}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#5F645D] max-w-[200px] truncate">
                            {c.ward ? <span className="font-semibold text-[#242723]">{c.ward}</span> : null}
                            {c.ward && c.address ? " · " : ""}
                            {c.address || `${Number(c.latitude).toFixed(4)}, ${Number(c.longitude).toFixed(4)}`}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-1 items-start">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sevClass}`}>
                                {c.severity || "Medium"}
                              </span>
                              <PriorityBadges complaint={c} />
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-[#242723]">
                            {confPct}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-[#242723]">
                            {c.report_count ?? 1}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge status={c.status} />
                          </td>
                          <td className="py-3.5 px-5 text-right no-print">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedComplaint(c);
                              }}
                              className="rounded-full bg-[#D7E0D4] hover:bg-[#425C49] text-[#242723] hover:text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                {!loadingData && filteredComplaints.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-sm text-[#5F645D]">
                      No complaints found. Click <strong>Load Demo Data</strong> above or adjust filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Slide-over Detail Drawer */}
      <ResolutionDrawer
        complaint={selectedComplaint}
        token={token}
        onClose={() => setSelectedComplaint(null)}
        onUpdated={handleUpdatedComplaint}
        onZoomImage={setZoomImage}
      />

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
