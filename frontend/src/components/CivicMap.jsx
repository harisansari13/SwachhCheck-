import { useEffect, useMemo, useState } from "react";
import { GoogleMap, InfoWindowF, MarkerF, useJsApiLoader } from "@react-google-maps/api";
import { Compass, MapPin, Navigation, RefreshCw, Sparkles, Users, X } from "lucide-react";
import StatusBadge from "./StatusBadge";
import { resolveMediaUrl } from "../services/api";

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const HAS_VALID_MAPS_KEY =
  Boolean(GOOGLE_MAPS_API_KEY) &&
  GOOGLE_MAPS_API_KEY !== "your_google_maps_api_key" &&
  !GOOGLE_MAPS_API_KEY.startsWith("your_");

const LIGHT_MAP_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#f7f9f4" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#334155" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#e2e8f0" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#dcfce7" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#dbeafe" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#dcfce7" }] },
];

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 };

export function getPinColor(complaint) {
  if (complaint.status === "Resolved") return "#15803D"; // Emerald green
  if (complaint.status === "In Progress") return "#D97706"; // Amber
  return "#DC2626"; // Red (Pending / High Severity / Rejected)
}

function makeMarkerIcon(color) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
      <path d="M16 0C7.163 0 0 7.163 0 16c0 11 16 24 16 24s16-13 16-24C32 7.163 24.837 0 16 0z" fill="${color}" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="16" cy="15" r="6" fill="#FFFFFF"/>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function useGoogleMapsGuard() {
  const [authFailed, setAuthFailed] = useState(false);

  useEffect(() => {
    const prev = window.gm_authFailure;
    window.gm_authFailure = () => {
      setAuthFailed(true);
      if (typeof prev === "function") prev();
    };
    return () => {
      window.gm_authFailure = prev;
    };
  }, []);

  const loader = useJsApiLoader({
    id: "swachhcheck-google-maps",
    googleMapsApiKey: HAS_VALID_MAPS_KEY ? GOOGLE_MAPS_API_KEY : "",
  });

  const canRenderGoogleMap =
    HAS_VALID_MAPS_KEY && loader.isLoaded && !loader.loadError && !authFailed;

  return { canRenderGoogleMap, isLoading: HAS_VALID_MAPS_KEY && !loader.isLoaded && !loader.loadError && !authFailed };
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. ADMIN LIVE MAP (with sleek InfoWindow + fallback Interactive Grid Map)
   ═══════════════════════════════════════════════════════════════════════════ */

function PinInfoCard({ complaint, onManage, onClose }) {
  const confPct =
    complaint.confidence != null ? `${Math.round(complaint.confidence * 100)}%` : "N/A";

  return (
    <div className="w-64 bg-white rounded-xl p-1 text-left font-sans">
      {complaint.image_url && (
        <div className="relative mb-2.5 overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F7F9F4]">
          <img
            src={resolveMediaUrl(complaint.image_url)}
            alt={complaint.category}
            className="h-28 w-full object-cover"
          />
          <span className="absolute top-2 left-2 rounded-full bg-white/90 backdrop-blur px-2 py-0.5 text-[10px] font-bold text-[#143322] shadow-sm">
            {complaint.tracking_id}
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <p className="text-sm font-bold text-[#143322] leading-tight">
            {complaint.category}
          </p>
          <p className="text-[11px] text-[#475569] mt-0.5 truncate max-w-[140px]">
            {complaint.ward || complaint.address || "Geotagged Issue"}
          </p>
        </div>
        <StatusBadge status={complaint.status} />
      </div>

      <div className="flex items-center justify-between text-xs text-[#475569] bg-[#F7F9F4] rounded-lg px-2.5 py-1.5 mb-3 border border-[#E2E8F0]">
        <span className="inline-flex items-center gap-1 font-medium">
          <Sparkles className="h-3.5 w-3.5 text-[#15803D]" />
          AI: <strong className="text-[#143322]">{confPct}</strong>
        </span>
        <span className="inline-flex items-center gap-1 font-medium">
          <Users className="h-3.5 w-3.5 text-[#15803D]" />
          Reports: <strong className="text-[#143322]">{complaint.report_count ?? 1}</strong>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onManage(complaint)}
          className="flex-1 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold py-2 px-3 transition-colors cursor-pointer"
        >
          Manage Issue
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F7F9F4] cursor-pointer"
            aria-label="Close info card"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminLiveMap({ complaints = [], onSelectComplaint }) {
  const { canRenderGoogleMap } = useGoogleMapsGuard();
  const [activePin, setActivePin] = useState(null);

  const validComplaints = useMemo(
    () =>
      complaints.filter(
        (c) => Number.isFinite(Number(c.latitude)) && Number.isFinite(Number(c.longitude))
      ),
    [complaints]
  );

  const center = useMemo(() => {
    if (validComplaints.length === 0) return DEFAULT_CENTER;
    const avgLat =
      validComplaints.reduce((acc, c) => acc + Number(c.latitude), 0) /
      validComplaints.length;
    const avgLng =
      validComplaints.reduce((acc, c) => acc + Number(c.longitude), 0) /
      validComplaints.length;
    return { lat: avgLat, lng: avgLng };
  }, [validComplaints]);

  // Compute normalized 10%-90% canvas positions for the fallback radar map
  const bounds = useMemo(() => {
    if (validComplaints.length === 0) {
      return { minLat: 28.58, maxLat: 28.65, minLng: 77.17, maxLng: 77.25 };
    }
    const lats = validComplaints.map((c) => Number(c.latitude));
    const lngs = validComplaints.map((c) => Number(c.longitude));
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latPad = Math.max((maxLat - minLat) * 0.25, 0.005);
    const lngPad = Math.max((maxLng - minLng) * 0.25, 0.005);
    return {
      minLat: minLat - latPad,
      maxLat: maxLat + latPad,
      minLng: minLng - lngPad,
      maxLng: maxLng + lngPad,
    };
  }, [validComplaints]);

  if (canRenderGoogleMap) {
    return (
      <div className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0]">
        <GoogleMap
          mapContainerStyle={{ width: "100%", height: "100%" }}
          center={center}
          zoom={validComplaints.length > 0 ? 13 : 11}
          options={{
            styles: LIGHT_MAP_STYLES,
            disableDefaultUI: false,
            streetViewControl: false,
            mapTypeControl: false,
          }}
        >
          {validComplaints.map((c) => (
            <MarkerF
              key={c.id}
              position={{ lat: Number(c.latitude), lng: Number(c.longitude) }}
              icon={makeMarkerIcon(getPinColor(c))}
              onClick={() => setActivePin(c)}
            />
          ))}

          {activePin && (
            <InfoWindowF
              position={{
                lat: Number(activePin.latitude),
                lng: Number(activePin.longitude),
              }}
              onCloseClick={() => setActivePin(null)}
            >
              <PinInfoCard
                complaint={activePin}
                onManage={(c) => {
                  setActivePin(null);
                  onSelectComplaint(c);
                }}
              />
            </InfoWindowF>
          )}
        </GoogleMap>
      </div>
    );
  }

  // Fallback Interactive Civic Coordinate Canvas (runs cleanly when Google Maps key isn't configured)
  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F7F9F4]">
      {/* Cartographic Light Grid Background */}
      <svg className="absolute inset-0 h-full w-full pointer-events-none" aria-hidden="true">
        <defs>
          <pattern id="civic-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E2E8F0" strokeWidth="1" />
          </pattern>
          <pattern id="civic-subgrid" width="160" height="160" patternUnits="userSpaceOnUse">
            <rect width="160" height="160" fill="url(#civic-grid)" />
            <path d="M 160 0 L 0 0 0 160" fill="none" stroke="#CBD5E1" strokeWidth="1.2" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#civic-subgrid)" />
        {/* Stylized civic road arcs */}
        <path
          d="M -20 120 Q 280 180 620 95 T 1200 160"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="10"
        />
        <path
          d="M 180 -20 Q 240 200 210 440"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="8"
        />
        <path
          d="M 520 -20 Q 590 220 670 440"
          fill="none"
          stroke="#DCFCE7"
          strokeWidth="12"
        />
      </svg>

      {/* Top badge */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-[#E2E8F0] px-3 py-1.5 shadow-sm">
        <Compass className="h-4 w-4 text-[#15803D]" />
        <span className="text-xs font-semibold text-[#143322]">
          Interactive Coordinate Map
        </span>
        <span className="text-[11px] text-[#475569] hidden sm:inline">
          · {validComplaints.length} geotagged pin{validComplaints.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Pins */}
      {validComplaints.map((c) => {
        const xPct =
          10 +
          ((Number(c.longitude) - bounds.minLng) /
            Math.max(bounds.maxLng - bounds.minLng, 0.0001)) *
            80;
        const yPct =
          90 -
          ((Number(c.latitude) - bounds.minLat) /
            Math.max(bounds.maxLat - bounds.minLat, 0.0001)) *
            80;

        const color = getPinColor(c);
        const isSelected = activePin?.id === c.id;

        return (
          <button
            key={c.id}
            type="button"
            onClick={() => setActivePin(c)}
            style={{
              left: `${Math.max(6, Math.min(94, xPct))}%`,
              top: `${Math.max(12, Math.min(88, yPct))}%`,
            }}
            className={`group absolute -translate-x-1/2 -translate-y-full z-10 transition-transform cursor-pointer ${
              isSelected ? "scale-125 z-20" : "hover:scale-110"
            }`}
            title={`${c.tracking_id} • ${c.category}`}
          >
            <div className="relative flex flex-col items-center">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-md"
                style={{ backgroundColor: color }}
              >
                <MapPin className="h-4 w-4 text-white" />
              </span>
              <span className="mt-0.5 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#143322] shadow-sm opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-[#E2E8F0]">
                {c.category}
              </span>
            </div>
          </button>
        );
      })}

      {validComplaints.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DCFCE7] mb-3">
            <MapPin className="h-6 w-6 text-[#15803D]" />
          </div>
          <p className="text-sm font-semibold text-[#143322]">
            No geotagged complaints match your current filter
          </p>
          <p className="text-xs text-[#475569] mt-1">
            Submit a report or adjust filters to view live pins.
          </p>
        </div>
      )}

      {/* Sleek White InfoWindow Card */}
      {activePin && (
        <div className="absolute bottom-3 right-3 z-30 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl">
          <PinInfoCard
            complaint={activePin}
            onManage={(c) => {
              setActivePin(null);
              onSelectComplaint(c);
            }}
            onClose={() => setActivePin(null)}
          />
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. CITIZEN PIN DROPPER MAP (for /report fine-tuning coordinates)
   ═══════════════════════════════════════════════════════════════════════════ */

export function PinDropperMap({ latitude, longitude, onChangeCoords, onRecenterGPS }) {
  const { canRenderGoogleMap } = useGoogleMapsGuard();

  const latNum = Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : DEFAULT_CENTER.lat;
  const lngNum = Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : DEFAULT_CENTER.lng;

  const [anchor, setAnchor] = useState({ lat: latNum, lng: lngNum });

  // Sync anchor when GPS initially loads from empty
  useEffect(() => {
    if (Number.isFinite(parseFloat(latitude)) && Number.isFinite(parseFloat(longitude))) {
      const nextLat = parseFloat(latitude);
      const nextLng = parseFloat(longitude);
      if (Math.abs(nextLat - anchor.lat) > 0.05 || Math.abs(nextLng - anchor.lng) > 0.05) {
        setAnchor({ lat: nextLat, lng: nextLng });
      }
    }
  }, [latitude, longitude, anchor.lat, anchor.lng]);

  const handleFallbackClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = 0.5 - (e.clientY - rect.top) / rect.height;
    // +/- 0.01 deg (~1.1 km window around anchor)
    const span = 0.015;
    const newLat = anchor.lat + relY * span;
    const newLng = anchor.lng + relX * span;
    onChangeCoords(newLat.toFixed(6), newLng.toFixed(6));
  };

  // Pin position inside fallback window
  const span = 0.015;
  const pinXPct = Math.max(8, Math.min(92, 50 + ((lngNum - anchor.lng) / span) * 100));
  const pinYPct = Math.max(12, Math.min(88, 50 - ((latNum - anchor.lat) / span) * 100));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-swachh-body flex items-center gap-1.5">
          <Navigation className="h-3.5 w-3.5 text-swachh-primary" />
          Pin Location Preview (click or drag to fine-tune)
        </span>
        {onRecenterGPS && (
          <button
            type="button"
            onClick={onRecenterGPS}
            className="inline-flex items-center gap-1 rounded-lg border border-swachh-border bg-white px-2.5 py-1 text-[11px] font-semibold text-swachh-primary hover:bg-swachh-accent transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Use GPS
          </button>
        )}
      </div>

      {canRenderGoogleMap ? (
        <div className="h-56 w-full overflow-hidden rounded-xl border border-swachh-border">
          <GoogleMap
            mapContainerStyle={{ width: "100%", height: "100%" }}
            center={{ lat: latNum, lng: lngNum }}
            zoom={16}
            onClick={(e) => {
              if (e.latLng) {
                onChangeCoords(e.latLng.lat().toFixed(6), e.latLng.lng().toFixed(6));
              }
            }}
            options={{
              styles: LIGHT_MAP_STYLES,
              streetViewControl: false,
              mapTypeControl: false,
              fullscreenControl: false,
            }}
          >
            <MarkerF
              position={{ lat: latNum, lng: lngNum }}
              draggable
              icon={makeMarkerIcon("#15803D")}
              onDragEnd={(e) => {
                if (e.latLng) {
                  onChangeCoords(e.latLng.lat().toFixed(6), e.latLng.lng().toFixed(6));
                }
              }}
            />
          </GoogleMap>
        </div>
      ) : (
        <div
          onClick={handleFallbackClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") onRecenterGPS?.();
          }}
          className="relative h-56 w-full overflow-hidden rounded-xl border border-swachh-border bg-swachh-bg cursor-crosshair select-none"
        >
          <svg className="absolute inset-0 h-full w-full pointer-events-none" aria-hidden="true">
            <defs>
              <pattern id="dropper-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#E2E8F0" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#dropper-grid)" />
            <circle cx="50%" cy="50%" r="48" fill="none" stroke="#DCFCE7" strokeWidth="2" />
            <circle cx="50%" cy="50%" r="96" fill="none" stroke="#E2E8F0" strokeDasharray="4 4" strokeWidth="1.5" />
          </svg>

          {/* Dropper Pin */}
          <div
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none transition-all duration-150"
            style={{ left: `${pinXPct}%`, top: `${pinYPct}%` }}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#15803D] border-2 border-white shadow-lg">
              <MapPin className="h-4 w-4 text-white" />
            </div>
          </div>

          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between rounded-lg bg-white/95 backdrop-blur px-3 py-1.5 text-[11px] text-swachh-body border border-swachh-border shadow-sm pointer-events-none">
            <span>
              Click anywhere on pad to drop pin
            </span>
            <span className="font-mono font-semibold text-swachh-heading">
              {latNum.toFixed(5)}, {lngNum.toFixed(5)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
