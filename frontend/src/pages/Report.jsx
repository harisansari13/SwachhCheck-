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
import {
  analyzeImage,
  saveRecentTrackingId,
  submitComplaint,
} from "../services/api";
import ConfirmationModal from "../components/ConfirmationModal";
import BoundingBoxOverlay from "../components/BoundingBoxOverlay";
import { PinDropperMap } from "../components/CivicMap";
import { useToast } from "../components/ToastProvider";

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
  { label: "Sample: Pothole" },
  { label: "Sample: Garbage" },
  { label: "Sample: Road Crack" },
];

const severityColors = {
  Low: { bg: "bg-[#D7E0D4]", text: "text-[#2E4735]" },
  Medium: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  High: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
  Critical: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
};

/**
 * Compress/resize large images (> 1.5 MB or > 1400px) directly on an HTML5 canvas,
 * falling back to browser-image-compression when needed.
 */
async function compressImageIfNeeded(file, maxDim = 1400, maxBytes = 1.5 * 1024 * 1024) {
  if (!file) return file;

  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    URL.revokeObjectURL(objectUrl);

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const needsResize = w > maxDim || h > maxDim || file.size > maxBytes;
    if (!needsResize) return file;

    const scale = Math.min(1, maxDim / Math.max(w, h, 1));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82)
    );
    if (blob && blob.size <= maxBytes) {
      return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
        type: "image/jpeg",
      });
    }
  } catch {
    /* fallback below */
  }

  try {
    return await imageCompression(file, {
      maxSizeMB: 1.4,
      maxWidthOrHeight: maxDim,
      useWebWorker: true,
    });
  } catch {
    return file;
  }
}

export default function Report() {
  const toast = useToast();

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
  const addressEditedByUser = useRef(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  /* ───── state: modal ───── */
  const [modal, setModal] = useState({ open: false, trackingId: "", civicPoints: 0 });

  /* ───── Reverse geocode (Google Maps Geocoder -> OpenStreetMap Nominatim fallback) ───── */
  const reverseGeocode = useCallback(async (lat, lng) => {
    if (addressEditedByUser.current) return;
    setResolvingAddress(true);

    try {
      // 1. Prefer Google Maps Geocoder if SDK is loaded
      if (window.google?.maps?.Geocoder) {
        const geocoder = new window.google.maps.Geocoder();
        const formatted = await new Promise((resolve) => {
          geocoder.geocode(
            { location: { lat: parseFloat(lat), lng: parseFloat(lng) } },
            (results, status) => {
              if (status === "OK" && results?.[0]?.formatted_address) {
                resolve(results[0].formatted_address);
              } else {
                resolve(null);
              }
            }
          );
        });
        if (formatted && !addressEditedByUser.current) {
          setForm((p) => ({ ...p, address: formatted }));
          return;
        }
      }

      // 2. Fallback to OpenStreetMap Nominatim
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lng)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.display_name && !addressEditedByUser.current) {
        setForm((p) => ({ ...p, address: data.display_name }));
      }
    } catch {
      /* non-blocking */
    } finally {
      setResolvingAddress(false);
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
          toast.info("GPS coordinates updated.");
        },
        () => {
          toast.info("Using map pin coordinates — drag the pin to adjust.");
        }
      );
    }
  }, [reverseGeocode, toast]);

  useEffect(() => {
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
        () => {}
      );
    }
  }, [reverseGeocode]);

  /* ───── pick / compress / analyze ───── */
  const processFile = useCallback(
    async (file) => {
      if (!file) return;
      setAiResult(null);
      setAiError(null);
      setAiAutoFilled(false);
      setAnalyzing(true);

      try {
        const compressed = await compressImageIfNeeded(file);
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
        toast.success(`AI scan complete: ${matchedCategory} detected`);
      } catch (err) {
        const msg = err.message || "AI analysis failed";
        setAiError(msg);
        setForm((p) => (p.category ? p : { ...p, category: "Garbage" }));
        toast.error(msg);
      } finally {
        setAnalyzing(false);
      }
    },
    [toast]
  );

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
    ctx.fillStyle = "#E6E2D8";
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = "#425C49";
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
    if (field === "address") {
      addressEditedByUser.current = val.trim().length > 0;
    }
    setForm((p) => ({ ...p, [field]: val }));
  };

  const handlePinCoords = (newLat, newLng) => {
    setForm((p) => ({ ...p, latitude: newLat, longitude: newLng }));
    reverseGeocode(newLat, newLng);
  };

  /* ───── submit ───── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const fd = new FormData();
      fd.append("image", imageFile);
      Object.entries(form).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      const res = await submitComplaint(fd);
      const tid = res.tracking_id || res.trackingId || "SWC-0000";
      const pts = res.civic_points ?? res.civicPoints ?? 50;
      saveRecentTrackingId(tid);
      setModal({
        open: true,
        trackingId: tid,
        civicPoints: pts,
      });
      toast.success(`Report ${tid} submitted (+${pts} Civic Points)`);
    } catch (err) {
      const msg = err.message || "Submission failed";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confidencePct = aiResult ? Math.round((aiResult.confidence || 0) * 100) : 0;
  const sevCfg = severityColors[aiResult?.severity] || severityColors.Medium;

  return (
    <section className="py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Page heading */}
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#242723]">
            Report a Civic Issue
          </h1>
          <p className="mt-2 text-[#5F645D]">
            Upload a street photo — our AI verifies damage and auto-selects the incident category.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-8 lg:grid-cols-2">
            {/* ═══════ LEFT: AI Vision Scanner ═══════ */}
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45 }}
              className="warm-card rounded-3xl p-6 sm:p-8"
            >
              <h2 className="text-lg font-display font-bold text-[#242723] mb-5 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                  <Sparkles className="h-4 w-4 text-[#425C49]" />
                </span>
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
                className={`relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 sm:p-8 cursor-pointer transition-colors ${
                  dragOver
                    ? "border-[#425C49] bg-[#D7E0D4]/40"
                    : "border-[#C5D0C2] bg-[#F5F3EE]/60 hover:border-[#425C49] hover:bg-[#D7E0D4]/25"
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
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FCFBF8]/80 backdrop-blur-xs rounded-2xl">
                        <Loader2 className="h-8 w-8 text-[#425C49] animate-spin" />
                        <span className="text-xs font-semibold text-[#242723]">
                          Analyzing street scene…
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D7E0D4]">
                      <Upload className="h-5 w-5 text-[#425C49]" />
                    </div>
                    <p className="text-sm text-[#5F645D] font-medium text-center">
                      Drag &amp; drop an image, or choose an option below
                    </p>
                    <p className="text-xs text-[#5F645D]/75">
                      JPG, PNG · Auto-compressed for fast mobile upload
                    </p>
                  </>
                )}

                {/* Dual Upload Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 w-full">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileRef.current?.click();
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#425C49] hover:bg-[#354C3B] text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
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
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E6E2D8] bg-[#FCFBF8] hover:bg-[#D7E0D4]/50 text-[#242723] px-5 py-2.5 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Camera className="h-4 w-4 text-[#425C49]" />
                    Take Live Photo
                  </button>
                </div>

                {/* Primary Gallery / File Picker Input */}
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] px-3.5 py-1.5 text-xs font-semibold text-[#425C49] transition-colors hover:bg-[#D7E0D4] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {s.label}
                  </button>
                ))}
              </div>

              {/* AI Results */}
              {aiResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#D7E0D4] text-[#242723] px-3 py-1 text-xs font-bold uppercase tracking-wide">
                      {aiResult.category}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${sevCfg.bg} ${sevCfg.text}`}
                    >
                      {aiResult.severity} Severity
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium text-[#5F645D] mb-1">
                      <span>AI Confidence</span>
                      <span className="font-bold text-[#242723]">{confidencePct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#E6E2D8] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#425C49] to-[#849983]"
                        initial={{ width: 0 }}
                        animate={{ width: `${confidencePct}%` }}
                        transition={{ duration: 0.7, ease: "easeOut" }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-[#5F645D]">
                    Inference time:{" "}
                    <span className="font-semibold text-[#242723]">
                      {aiResult.inference_time_ms ?? "—"} ms
                    </span>
                  </p>
                </motion.div>
              )}

              {aiError && (
                <div className="mt-4 flex items-center justify-between gap-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {aiError}
                  </span>
                  {imageFile && (
                    <button
                      type="button"
                      onClick={() => processFile(imageFile)}
                      className="rounded-full bg-white border border-rose-200 px-3 py-1 font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </motion.div>

            {/* ═══════ RIGHT: Geotagging & Incident Details ═══════ */}
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="warm-card rounded-3xl p-6 sm:p-8"
            >
              <h2 className="text-lg font-display font-bold text-[#242723] mb-5 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                  <Camera className="h-4 w-4 text-[#425C49]" />
                </span>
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
                    <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={form.latitude}
                      onChange={updateField("latitude")}
                      required
                      placeholder="Auto-detected"
                      className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={form.longitude}
                      onChange={updateField("longitude")}
                      required
                      placeholder="Auto-detected"
                      className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                    />
                  </div>
                </div>

                {/* Address */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#5F645D]">
                      Address
                    </label>
                    {resolvingAddress && (
                      <span className="text-[11px] font-medium text-[#425C49]">
                        Resolving street address…
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={form.address}
                    onChange={updateField("address")}
                    placeholder="Auto-resolved from GPS pin (or type manually)"
                    className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                  />
                </div>

                {/* Ward & Category */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                      Municipal Ward
                    </label>
                    <input
                      type="text"
                      value={form.ward}
                      onChange={updateField("ward")}
                      placeholder="e.g., Ward 14"
                      className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-[#5F645D]">
                        Category
                      </label>
                      {aiAutoFilled && form.category && (
                        <span className="inline-flex items-center rounded-full bg-[#D7E0D4] px-2.5 py-0.5 text-[10px] font-bold text-[#242723]">
                          ✨ AI Auto-selected
                        </span>
                      )}
                    </div>
                    <select
                      value={form.category}
                      onChange={updateField("category")}
                      className={`w-full rounded-2xl px-4 py-2.5 text-sm font-medium text-[#242723] transition-all duration-300 focus:outline-none ${
                        aiAutoFilled && form.category
                          ? "border-2 border-[#425C49] bg-[#D7E0D4]/35 ring-4 ring-[#425C49]/15 shadow-sm"
                          : "border border-[#E6E2D8] bg-[#F5F3EE] focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49]"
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
                    <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                      Reporter Name <span className="text-[#CC6F42]">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.reporter_name}
                      onChange={updateField("reporter_name")}
                      required
                      placeholder="Your full name"
                      className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                      Reporter Phone
                    </label>
                    <input
                      type="tel"
                      value={form.reporter_phone}
                      onChange={updateField("reporter_phone")}
                      placeholder="Optional"
                      className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all"
                    />
                  </div>
                </div>

                {/* Landmark Notes */}
                <div>
                  <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                    Landmark / Notes
                  </label>
                  <textarea
                    value={form.landmark_notes}
                    onChange={updateField("landmark_notes")}
                    placeholder="Any nearby landmarks or additional notes"
                    rows={2}
                    className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723] placeholder:text-[#5F645D]/50 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49] transition-all resize-none"
                  />
                </div>

                {submitError && (
                  <div className="flex items-center gap-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {submitError}
                  </div>
                )}

                {/* Terracotta Primary Submit Pill */}
                <button
                  type="submit"
                  disabled={!imageFile || submitting || analyzing}
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3.5 text-sm shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Report…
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
