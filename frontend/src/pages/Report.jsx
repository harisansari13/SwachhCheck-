import { useState, useRef, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import imageCompression from "browser-image-compression";
import {
  Upload,
  Camera,
  Loader2,
  Sparkles,
  ImagePlus,
  AlertTriangle,
} from "lucide-react";
import { analyzeImage, submitComplaint } from "../services/api";
import ConfirmationModal from "../components/ConfirmationModal";
import BoundingBoxOverlay from "../components/BoundingBoxOverlay";
import { PinDropperMap } from "../components/CivicMap";

const CATEGORIES = [
  "Pothole",
  "Road Crack",
  "Garbage",
  "Broken Drain",
  "Street Light",
  "Water Logging",
  "Other",
];

function matchCategoryOption(rawCategory) {
  if (!rawCategory) return "Garbage";
  const lower = String(rawCategory).trim().toLowerCase();
  const exact = CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes("pothole")) return "Pothole";
  if (lower.includes("crack")) return "Road Crack";
  if (
    lower.includes("garbage") ||
    lower.includes("trash") ||
    lower.includes("waste") ||
    lower.includes("debris") ||
    lower.includes("litter")
  ) {
    return "Garbage";
  }
  if (lower.includes("drain")) return "Broken Drain";
  if (lower.includes("light")) return "Street Light";
  if (lower.includes("water")) return "Water Logging";
  return "Garbage";
}

const SAMPLE_LABELS = [
  { label: "Sample: Pothole", color: "#92400E" },
  { label: "Sample: Garbage", color: "#166534" },
  { label: "Sample: Road Crack", color: "#1E40AF" },
];

const severityColors = {
  Low: { bg: "bg-[#DCFCE7]", text: "text-[#166534]" },
  Medium: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  High: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
  Critical: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
};

export default function Report() {
  /* ───── state: image / AI ───── */
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiError, setAiError] = useState(null);
  const [aiAutoFilled, setAiAutoFilled] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();
  const cameraFileRef = useRef();

  /* ───── state: form ───── */
  const [form, setForm] = useState({
    reporter_name: "",
    reporter_phone: "",
    latitude: "28.613900",
    longitude: "77.209000",
    address: "",
    ward: "",
    category: "",
    landmark_notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  /* ───── state: modal ───── */
  const [modal, setModal] = useState({ open: false, trackingId: "", civicPoints: 0 });

  /* ───── Reverse geocode helper ───── */
  const reverseGeocode = useCallback(async (lat, lng) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lng)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.display_name) {
        setForm((p) => (p.address ? p : { ...p, address: data.display_name }));
      }
    } catch {
      // Non-blocking reverse geocode
    }
  }, []);

  /* ───── GPS auto-fill ───── */
  const requestGPS = useCallback(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          setForm((p) => ({
            ...p,
            latitude: lat,
            longitude: lng,
          }));
          reverseGeocode(lat, lng);
        },
        () => { }
      );
    }
  }, [reverseGeocode]);

  useEffect(() => {
    requestGPS();
  }, [requestGPS]);

  /* ───── pick / compress / analyze ───── */
  const processFile = useCallback(async (file) => {
    if (!file) return;
    setAiResult(null);
    setAiError(null);
    setAiAutoFilled(false);
    setAnalyzing(true);

    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });
      setImageFile(compressed);
      setPreview(URL.createObjectURL(compressed));

      const data = await analyzeImage(compressed);
      const matchedCategory = matchCategoryOption(data?.category);
      const normalizedResult = {
        ...data,
        detected: Boolean(data?.detected ?? true),
        category: matchedCategory,
      };
      setAiResult(normalizedResult);
      setForm((p) => ({ ...p, category: matchedCategory }));
      setAiAutoFilled(true);
    } catch (err) {
      setAiError(err.message || "Analysis failed");
      // Ensure citizen still gets a recommended category rather than blank placeholder
      setForm((p) => (p.category ? p : { ...p, category: "Garbage" }));
    } finally {
      setAnalyzing(false);
    }
  }, []);

  const onFileChange = (e) => {
    const selected = e.target.files?.[0];
    e.target.value = "";
    processFile(selected);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    processFile(e.dataTransfer.files?.[0]);
  };

  /* ───── sample buttons ───── */
  const handleSample = async (label) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = "#475569";
    ctx.font = "bold 28px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, 320, 250);
    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `${label.replace(/\s/g, "_").toLowerCase()}.jpg`, {
          type: "image/jpeg",
        });
        processFile(file);
      }
    }, "image/jpeg");
  };

  /* ───── form helpers ───── */
  const updateField = (field) => (e) => {
    const val = e.target.value;
    if (field === "category") {
      setAiAutoFilled(false);
    }
    setForm((p) => ({ ...p, [field]: val }));
  };

  const handlePinCoords = (newLat, newLng) => {
    setForm((p) => ({ ...p, latitude: newLat, longitude: newLng }));
  };

  /* ───── submit ───── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const fd = new FormData();
      fd.append("image", imageFile);
      Object.entries(form).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      const res = await submitComplaint(fd);
      setModal({
        open: true,
        trackingId: res.tracking_id || res.trackingId || "SWC-0000",
        civicPoints: res.civic_points ?? res.civicPoints ?? 50,
      });
    } catch (err) {
      setSubmitError(err.message || "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  /* ───── render helpers ───── */
  const confidencePct = aiResult ? Math.round((aiResult.confidence || 0) * 100) : 0;
  const sevCfg = severityColors[aiResult?.severity] || severityColors.Medium;

  return (
    <section className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Page heading */}
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-swachh-heading">
            Report a Civic Issue
          </h1>
          <p className="mt-2 text-swachh-body">
            Upload an image — our AI will detect damage and auto-select the incident category.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-8 lg:grid-cols-2">
            {/* ═══════ LEFT: AI Vision Scanner ═══════ */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5 }}
              className="bg-white rounded-2xl border border-swachh-border shadow-sm p-6 sm:p-8"
            >
              <h2 className="text-lg font-display font-bold text-swachh-heading mb-5 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-swachh-primary" />
                AI Vision Scanner
              </h2>

              {/* Upload zone */}
              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 sm:p-8 cursor-pointer transition-colors ${dragOver
                    ? "border-swachh-primary bg-swachh-accent/40"
                    : "border-swachh-border hover:border-swachh-primary/50 hover:bg-swachh-accent/20"
                  }`}
              >
                {preview ? (
                  <div className="relative w-full flex justify-center">
                    <BoundingBoxOverlay
                      src={preview}
                      alt="Uploaded civic issue preview"
                      detections={aiResult?.detections || []}
                      boundingBoxes={aiResult?.bounding_boxes || []}
                      className="max-h-[360px]"
                    />
                    {analyzing && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/70 rounded-xl">
                        <Loader2 className="h-8 w-8 text-swachh-primary animate-spin" />
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <Upload className="h-10 w-10 text-swachh-primary/60" />
                    <p className="text-sm text-swachh-body font-medium text-center">
                      Drag &amp; drop an image, or choose an option below
                    </p>
                    <p className="text-xs text-swachh-body/60">
                      JPG, PNG up to 10 MB (auto-compressed)
                    </p>
                  </>
                )}

                {/* Dual Mobile-Friendly Upload Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 w-full">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileRef.current?.click();
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Upload from Gallery
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      cameraFileRef.current?.click();
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#DCFCE7] hover:border-[#15803D]/40 text-[#143322] px-4 py-2.5 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Camera className="h-4 w-4 text-[#15803D]" />
                    Take Live Photo
                  </button>
                </div>

                {/* Primary Gallery / File Picker Input (NO capture attribute) */}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={onFileChange}
                  className="hidden"
                />
                {/* Dedicated Rear-Camera Capture Input */}
                <input
                  ref={cameraFileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={onFileChange}
                  className="hidden"
                />
              </div>

              {/* Sample buttons */}
              <div className="flex flex-wrap gap-2 mt-4">
                {SAMPLE_LABELS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => handleSample(s.label)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-swachh-border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-swachh-accent cursor-pointer"
                    style={{ color: s.color }}
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {s.label}
                  </button>
                ))}
              </div>

              {/* AI Results */}
              {aiResult && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-swachh-accent text-swachh-primary px-3 py-1 text-xs font-semibold uppercase tracking-wide">
                      {aiResult.category}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${sevCfg.bg} ${sevCfg.text}`}
                    >
                      {aiResult.severity}
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium text-swachh-body mb-1">
                      <span>Confidence</span>
                      <span>{confidencePct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-swachh-primary to-emerald-400"
                        initial={{ width: 0 }}
                        animate={{ width: `${confidencePct}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-swachh-body">
                    Inference time:{" "}
                    <span className="font-semibold text-swachh-heading">
                      {aiResult.inference_time_ms ?? "—"} ms
                    </span>
                  </p>
                </motion.div>
              )}

              {aiError && (
                <div className="mt-4 flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-xl px-4 py-3">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {aiError}
                </div>
              )}
            </motion.div>

            {/* ═══════ RIGHT: Geotagging & Incident Details ═══════ */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="bg-white rounded-2xl border border-swachh-border shadow-sm p-6 sm:p-8"
            >
              <h2 className="text-lg font-display font-bold text-swachh-heading mb-5 flex items-center gap-2">
                <Camera className="h-5 w-5 text-swachh-primary" />
                Geotagging &amp; Incident Details
              </h2>

              <div className="space-y-5">
                {/* Interactive Pin Dropper Map */}
                <PinDropperMap
                  latitude={form.latitude}
                  longitude={form.longitude}
                  onChangeCoords={handlePinCoords}
                  onRecenterGPS={requestGPS}
                />

                {/* Lat / Lng */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-swachh-body mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={form.latitude}
                      onChange={updateField("latitude")}
                      required
                      placeholder="Auto-detected"
                      className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-swachh-body mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={form.longitude}
                      onChange={updateField("longitude")}
                      required
                      placeholder="Auto-detected"
                      className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                    />
                  </div>
                </div>

                {/* Address */}
                <div>
                  <label className="block text-xs font-semibold text-swachh-body mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={updateField("address")}
                    placeholder="Street address"
                    className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                  />
                </div>

                {/* Ward & Category */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-swachh-body mb-1">
                      Municipal Ward
                    </label>
                    <input
                      type="text"
                      value={form.ward}
                      onChange={updateField("ward")}
                      placeholder="e.g., Ward 14"
                      className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-swachh-body">
                        Category
                      </label>
                      {aiAutoFilled && form.category && (
                        <span className="inline-flex items-center rounded-full bg-[#DCFCE7] border border-[#15803D]/25 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                          ✨ AI Auto-selected
                        </span>
                      )}
                    </div>
                    <select
                      value={form.category}
                      onChange={updateField("category")}
                      className={`w-full rounded-xl px-4 py-2.5 text-sm font-medium text-swachh-heading transition-all duration-300 focus:outline-none ${aiAutoFilled && form.category
                          ? "border-2 border-[#15803D] bg-[#DCFCE7]/35 ring-4 ring-[#15803D]/15 shadow-sm"
                          : "border border-swachh-border bg-swachh-bg focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary"
                        }`}
                    >
                      <option value="">Select category</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {aiAutoFilled && form.category === c
                            ? `${c} (✨ AI Auto-selected)`
                            : c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Reporter Name & Phone */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-swachh-body mb-1">
                      Reporter Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.reporter_name}
                      onChange={updateField("reporter_name")}
                      required
                      placeholder="Your full name"
                      className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-swachh-body mb-1">
                      Reporter Phone
                    </label>
                    <input
                      type="tel"
                      value={form.reporter_phone}
                      onChange={updateField("reporter_phone")}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all"
                    />
                  </div>
                </div>

                {/* Landmark Notes */}
                <div>
                  <label className="block text-xs font-semibold text-swachh-body mb-1">
                    Landmark / Notes
                  </label>
                  <textarea
                    value={form.landmark_notes}
                    onChange={updateField("landmark_notes")}
                    placeholder="Any nearby landmarks or additional notes"
                    rows={2}
                    className="w-full rounded-xl border border-swachh-border bg-swachh-bg px-4 py-2.5 text-sm text-swachh-heading placeholder:text-swachh-body/40 focus:outline-none focus:ring-2 focus:ring-swachh-primary/30 focus:border-swachh-primary transition-all resize-none"
                  />
                </div>

                {/* Submit error */}
                {submitError && (
                  <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-xl px-4 py-3">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {submitError}
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={!imageFile || submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-swachh-primary text-white font-semibold py-3.5 text-sm shadow-lg shadow-swachh-primary/20 hover:bg-swachh-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting…
                    </>
                  ) : (
                    "Submit Report"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        </form>
      </div>

      {/* Confirmation modal */}
      <ConfirmationModal
        isOpen={modal.open}
        onClose={() => setModal((p) => ({ ...p, open: false }))}
        trackingId={modal.trackingId}
        civicPoints={modal.civicPoints}
      />
    </section>
  );
}
