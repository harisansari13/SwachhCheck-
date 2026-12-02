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
  Filter,
  Flame,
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
} from "lucide-react";
import {
  adminLogin,
  clearAuthToken,
  exportComplaintsCsv,
  fetchAnalyticsSummary,
  fetchComplaints,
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

const SEVERITY_BADGE = {
  Low: "bg-[#DCFCE7] text-[#166534]",
  Medium: "bg-[#FEF3C7] text-[#92400E]",
  High: "bg-[#FEE2E2] text-[#991B1B]",
};

function KPICard({ icon: Icon, label, value, badgeText, badgeClass }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm hover:shadow-md transition-shadow print-surface">
      <div className="flex items-center justify-between mb-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7]">
          <Icon className="h-5 w-5 text-[#15803D]" />
        </div>
        {badgeText && (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
            {badgeText}
          </span>
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-display font-extrabold text-[#143322]">
        {value}
      </p>
      <p className="text-xs font-medium text-[#475569] mt-1">{label}</p>
    </div>
  );
}

function PriorityBadges({ complaint }) {
  const count = complaint.report_count ?? 1;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {count > 1 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900 whitespace-nowrap">
          <Flame className="h-3 w-3 text-amber-600" />
          {count}x Reported
        </span>
      )}
      {complaint.is_sla_breached && (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800 whitespace-nowrap">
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
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleDemoFill = () => {
    setUsername("admin");
    setPassword("SwachhAdmin@2026");
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await adminLogin(username.trim(), password);
      setAuthToken(data.access_token);
      onSuccess(data.access_token, username.trim());
    } catch (err) {
      setError(err.message || "Invalid officer credentials");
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
        className="mx-auto max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-lg p-7 sm:p-9"
      >
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DCFCE7] mb-4">
            <ShieldCheck className="h-7 w-7 text-[#15803D]" />
          </div>
          <h1 className="text-2xl font-display font-extrabold text-[#143322]">
            Admin Command Center
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Municipal Officer Portal — Sign in to verify &amp; resolve civic issues
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">
              Officer Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="Enter officer username"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-4 py-2.5 text-sm text-[#143322] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter password"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-4 py-2.5 text-sm text-[#143322] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold py-3 text-sm shadow-lg shadow-[#15803D]/20 disabled:opacity-60 transition-colors cursor-pointer"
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
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] hover:bg-[#DCFCE7] text-[#15803D] font-semibold py-2.5 text-xs transition-colors cursor-pointer"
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
   SLIDE-OVER RESOLUTION DRAWER
   ═══════════════════════════════════════════════════════════════════════════ */

function ResolutionDrawer({ complaint, token, onClose, onUpdated }) {
  const [status, setStatus] = useState(complaint?.status || "Pending");
  const [adminNotes, setAdminNotes] = useState(complaint?.admin_notes || "");
  const [afterFile, setAfterFile] = useState(null);
  const [afterPreview, setAfterPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const afterInputRef = useRef();

  useEffect(() => {
    if (complaint) {
      setStatus(complaint.status || "Pending");
      setAdminNotes(complaint.admin_notes || "");
      setAfterFile(null);
      setAfterPreview(null);
      setError(null);
    }
  }, [complaint]);

  if (!complaint) return null;

  const handleAfterFile = async (file) => {
    if (!file) return;
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });
      setAfterFile(compressed);
      setAfterPreview(URL.createObjectURL(compressed));
      setStatus("Resolved");
    } catch {
      setAfterFile(file);
      setAfterPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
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
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message || "Failed to update complaint");
    } finally {
      setSaving(false);
    }
  };

  const confPct =
    complaint.confidence != null ? `${Math.round(complaint.confidence * 100)}%` : "N/A";
  const sevClass = SEVERITY_BADGE[complaint.severity] || SEVERITY_BADGE.Medium;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end no-print">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#143322]/30 backdrop-blur-xs"
        />

        {/* Drawer Panel */}
        <motion.aside
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          className="relative z-10 w-full max-w-lg bg-white h-full overflow-y-auto shadow-2xl border-l border-[#E2E8F0] flex flex-col"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-20 flex items-center justify-between bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-6 py-4">
            <div>
              <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
                Issue Inspection
              </p>
              <h2 className="text-lg font-display font-extrabold text-[#143322]">
                {complaint.tracking_id}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F7F9F4] cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-6 space-y-6 flex-1">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={complaint.status} />
              <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${sevClass}`}>
                {complaint.severity || "Medium"} Severity
              </span>
              <span className="rounded-full bg-[#DCFCE7] text-[#15803D] px-3 py-1 text-xs font-semibold">
                {complaint.category} · AI {confPct}
              </span>
              <span className="rounded-full bg-[#F7F9F4] border border-[#E2E8F0] text-[#475569] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#15803D]" />
                {complaint.report_count ?? 1} report(s)
              </span>
              <PriorityBadges complaint={complaint} />
            </div>

            {/* Citizen Photo + AI Bounding Boxes */}
            <div>
              <p className="text-xs font-semibold text-[#475569] uppercase tracking-wide mb-2">
                Original Citizen Photo (AI Bounding Boxes)
              </p>
              {complaint.image_url ? (
                <BoundingBoxOverlay
                  src={complaint.image_url}
                  alt={complaint.category}
                  boundingBoxes={complaint.bounding_boxes || []}
                  className="max-h-64"
                />
              ) : (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] p-6 text-center text-xs text-[#475569]">
                  No citizen image attached.
                </div>
              )}
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F7F9F4] border border-[#E2E8F0] p-4 text-xs">
              <div>
                <p className="text-[#475569] font-medium">Reporter</p>
                <p className="font-semibold text-[#143322] mt-0.5">
                  {complaint.reporter_name}
                  {complaint.reporter_phone ? ` (${complaint.reporter_phone})` : ""}
                </p>
              </div>
              <div>
                <p className="text-[#475569] font-medium">Ward</p>
                <p className="font-semibold text-[#143322] mt-0.5">
                  {complaint.ward || "Not specified"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[#475569] font-medium">GPS Coordinates</p>
                <p className="font-mono font-semibold text-[#143322] mt-0.5">
                  {Number(complaint.latitude).toFixed(6)}, {Number(complaint.longitude).toFixed(6)}
                </p>
              </div>
              {complaint.address && (
                <div className="col-span-2">
                  <p className="text-[#475569] font-medium">Address</p>
                  <p className="font-semibold text-[#143322] mt-0.5">{complaint.address}</p>
                </div>
              )}
              {complaint.landmark_notes && (
                <div className="col-span-2">
                  <p className="text-[#475569] font-medium">Landmark / Citizen Notes</p>
                  <p className="text-[#143322] mt-0.5">{complaint.landmark_notes}</p>
                </div>
              )}
            </div>

            {/* Status Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Update Resolution Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-4 py-2.5 text-sm font-medium text-[#143322] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            {/* Admin Notes */}
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Municipal Officer Notes
              </label>
              <textarea
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="e.g., Field crew dispatched, pothole patched & surface leveled."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-4 py-2.5 text-sm text-[#143322] placeholder:text-[#475569]/50 focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D] resize-none"
              />
            </div>

            {/* Upload After-Resolution Photo Dropzone */}
            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Upload After-Resolution Photo (Proof of Cleanup)
              </label>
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
                className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? "border-[#15803D] bg-[#DCFCE7]/50"
                    : "border-[#E2E8F0] hover:border-[#15803D]/60 hover:bg-[#DCFCE7]/20"
                }`}
              >
                {afterPreview || complaint.after_image_url ? (
                  <div className="space-y-2">
                    <img
                      src={afterPreview || resolveMediaUrl(complaint.after_image_url)}
                      alt="After resolution proof"
                      className="max-h-48 w-full object-cover rounded-lg border border-[#E2E8F0]"
                    />
                    <p className="text-xs font-medium text-[#15803D]">
                      {afterPreview ? "New cleanup photo ready to upload" : "Existing resolution proof (click to replace)"}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Upload className="h-7 w-7 text-[#15803D]/70" />
                    <p className="text-xs font-medium text-[#475569]">
                      Drag &amp; drop after-cleanup photo, or{" "}
                      <span className="text-[#15803D] underline">browse</span>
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

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold py-3 text-sm shadow-lg shadow-[#15803D]/20 disabled:opacity-60 transition-colors cursor-pointer"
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
                className="rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7F9F4] text-[#475569] font-semibold px-4 py-3 text-sm transition-colors cursor-pointer"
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
  const [token, setToken] = useState(() => getAuthToken());
  const [officer, setOfficer] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getAuthToken()));

  const [complaints, setComplaints] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [demoFeedback, setDemoFeedback] = useState(null);
  const [exportError, setExportError] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Selected complaint for slide-over drawer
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
    try {
      const [list, summary] = await Promise.all([
        fetchComplaints(overdueOnly ? { overdue_only: true } : {}),
        fetchAnalyticsSummary(),
      ]);
      setComplaints(list);
      setAnalytics(summary);
    } catch (err) {
      console.error("Dashboard load failed:", err);
    } finally {
      setLoadingData(false);
    }
  }, [overdueOnly]);

  useEffect(() => {
    if (token && officer) {
      loadDashboardData();
    }
  }, [token, officer, loadDashboardData]);

  const handleLogout = () => {
    clearAuthToken();
    setToken(null);
    setOfficer(null);
  };

  const handleUpdatedComplaint = (updated) => {
    setComplaints((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    fetchAnalyticsSummary().then(setAnalytics).catch(() => {});
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setExportError(null);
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
    } catch (err) {
      setExportError(err.message || "CSV export failed");
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    setExportError(null);
    setDemoFeedback(null);
    try {
      const res = await seedDemoComplaints(token);
      setDemoFeedback(res.message || `Loaded ${res.inserted} demo complaint(s).`);
      await loadDashboardData();
    } catch (err) {
      setExportError(err.message || "Failed to load demo data");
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
        <Loader2 className="h-8 w-8 text-[#15803D] animate-spin" />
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
        {/* Printable Municipal Summary Header (only visible on print / PDF) */}
        <div className="hidden print-only border-b-2 border-[#15803D] pb-4 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[#143322]">
                SwachhCheck — Municipal Civic Action Report
              </h1>
              <p className="text-xs text-[#475569] mt-1">
                Generated by Officer: {officer} ·{" "}
                {new Date().toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            </div>
            <div className="text-right text-xs text-[#475569]">
              <p>
                Filters: {statusFilter || "All Statuses"} · {categoryFilter || "All Categories"} ·{" "}
                {wardFilter || "All Wards"}
                {overdueOnly ? " · SLA Overdue Only" : ""}
              </p>
              <p className="font-semibold text-[#143322] mt-0.5">
                Showing {filteredComplaints.length} complaint(s)
              </p>
            </div>
          </div>
        </div>

        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 no-print">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#15803D] mb-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              Municipal Officer: {officer}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#143322]">
              Admin Command Center
            </h1>
            <p className="text-sm text-[#475569] mt-0.5">
              Live civic damage GIS map, SLA escalation queue &amp; municipal analytics
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadDashboardData}
              disabled={loadingData}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7F9F4] px-4 py-2.5 text-xs font-semibold text-[#143322] shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#15803D] ${loadingData ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 px-4 py-2.5 text-xs font-semibold text-[#475569] shadow-xs transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Top KPI Row */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <KPICard
            icon={Activity}
            label="Total Civic Issues"
            value={analytics?.total_complaints ?? complaints.length}
            badgeText={`${analytics?.high_severity ?? 0} High Severity`}
            badgeClass="bg-[#FEE2E2] text-[#991B1B]"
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
          />
          <KPICard
            icon={Wrench}
            label="In Progress"
            value={analytics?.in_progress ?? 0}
            badgeText="Field Active"
            badgeClass="bg-[#DBEAFE] text-[#1E40AF]"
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
            badgeClass="bg-[#DCFCE7] text-[#166534]"
          />
        </div>

        {/* Visual Analytics Charts (Category Distribution & Ward Resolution Progress) */}
        <AnalyticsCharts
          categoryBreakdown={analytics?.category_breakdown || []}
          wardResolutionBreakdown={analytics?.ward_resolution_breakdown || []}
          activeCategoryFilter={categoryFilter}
          onToggleCategory={(cat) => setCategoryFilter(cat)}
        />

        {/* Interactive Live Map Card */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5 sm:p-6 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-display font-bold text-[#143322] flex items-center gap-2">
                <MapPin className="h-5 w-5 text-[#15803D]" />
                Interactive Live Complaint Map
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Click any pin to inspect AI detection details and open resolution controls
              </p>
            </div>

            {/* Pin Color Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                Pending / High Severity
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                In Progress
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" />
                Resolved
              </span>
            </div>
          </div>

          <AdminLiveMap
            complaints={filteredComplaints}
            onSelectComplaint={(c) => setSelectedComplaint(c)}
          />
        </div>

        {/* Filterable Complaint Queue Table + Export Toolbar */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden print-surface">
          <div className="p-5 sm:p-6 border-b border-[#E2E8F0] space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-display font-bold text-[#143322] flex items-center gap-2">
                <Filter className="h-5 w-5 text-[#15803D]" />
                Complaint Queue ({filteredComplaints.length})
              </h2>

              {/* Municipal Export & Demo Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSeedDemo}
                  disabled={seedingDemo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] hover:bg-[#DCFCE7] hover:border-[#15803D]/30 text-[#143322] px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {seedingDemo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#15803D]" />
                  ) : (
                    <Database className="h-3.5 w-3.5 text-[#15803D]" />
                  )}
                  Load Demo Data
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={exportingCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-4 py-2 text-xs font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#DCFCE7] hover:border-[#15803D]/30 text-[#143322] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#15803D]" />
                  Print / Save PDF
                </button>
              </div>
            </div>

            {demoFeedback && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#DCFCE7]/60 border border-[#15803D]/25 px-3.5 py-2 text-xs font-medium text-[#143322]">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />
                  {demoFeedback}
                </span>
                <button
                  type="button"
                  onClick={() => setDemoFeedback(null)}
                  className="text-[#475569] hover:text-[#143322] cursor-pointer"
                  aria-label="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {exportError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-medium text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {exportError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="h-3.5 w-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, address..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] pl-8 pr-3 py-2 text-xs text-[#143322] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-3 py-2 text-xs font-medium text-[#143322]"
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
                className="rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-3 py-2 text-xs font-medium text-[#143322]"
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
                className="rounded-xl border border-[#E2E8F0] bg-[#F7F9F4] px-3 py-2 text-xs font-medium text-[#143322]"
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
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  overdueOnly
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-[#F7F9F4] text-[#475569] border-[#E2E8F0] hover:bg-rose-50 hover:text-rose-700"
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
                <tr className="bg-[#F7F9F4] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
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
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredComplaints.map((c) => {
                  const sevClass = SEVERITY_BADGE[c.severity] || SEVERITY_BADGE.Medium;
                  const confPct =
                    c.confidence != null ? `${Math.round(c.confidence * 100)}%` : "—";
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedComplaint(c)}
                      className="hover:bg-[#F7F9F4]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-bold text-[#143322] whitespace-nowrap">
                        {c.tracking_id}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {c.image_url && (
                            <img
                              src={resolveMediaUrl(c.image_url)}
                              alt={c.category}
                              className="h-9 w-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0 no-print"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-[#143322] text-xs sm:text-sm">
                              {c.category}
                            </p>
                            <p className="text-[11px] text-[#475569]">
                              {c.reporter_name}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] max-w-[200px] truncate">
                        {c.ward ? <span className="font-semibold text-[#143322]">{c.ward}</span> : null}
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
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#143322]">
                        {confPct}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#143322]">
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
                          className="rounded-lg bg-[#DCFCE7] hover:bg-[#15803D] text-[#15803D] hover:text-white px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredComplaints.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-sm text-[#475569]">
                      {loadingData
                        ? "Loading municipal complaint queue…"
                        : "No complaints found matching your filters."}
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
      />
    </section>
  );
}
