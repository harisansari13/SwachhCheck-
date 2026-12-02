const rawBase = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

// Default to "" so every request uses relative /api/... and /uploads/... via Vite's proxy
export const API_BASE_URL = rawBase.endsWith("/api")
  ? rawBase.slice(0, -4)
  : rawBase;

const TOKEN_STORAGE_KEY = "swachhcheck_admin_token";

/**
 * Resolve relative `/uploads/...` media paths via API_BASE_URL (default: relative `/uploads/...`).
 */
export function resolveMediaUrl(url) {
  if (!url) return "";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("blob:") ||
    url.startsWith("data:")
  ) {
    return url;
  }
  const normalizedPath = url.startsWith("/") ? url : `/${url}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getAuthToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function analyzeImage(file) {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${API_BASE_URL}/api/ai/analyze`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) throw new Error(`Analysis failed (${res.status})`);
  return res.json();
}

export async function submitComplaint(formData) {
  const res = await fetch(`${API_BASE_URL}/api/complaints/`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Submission failed (${res.status})`);
  }
  return res.json();
}

export async function fetchComplaints(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) {
      params.append(k, String(v));
    }
  });
  const qs = params.toString();
  const res = await fetch(`${API_BASE_URL}/api/complaints/${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(`Fetch complaints failed (${res.status})`);
  return res.json();
}

export async function exportComplaintsCsv(filters = {}, token) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== false) {
      params.append(k, String(v));
    }
  });
  const qs = params.toString();
  const res = await fetch(
    `${API_BASE_URL}/api/complaints/export/csv${qs ? `?${qs}` : ""}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `CSV export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "swachhcheck_municipal_report.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function trackComplaint(trackingId) {
  const res = await fetch(
    `${API_BASE_URL}/api/complaints/track/${encodeURIComponent(trackingId)}`
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Tracking failed (${res.status})`);
  }
  return res.json();
}

export async function fetchStats() {
  const res = await fetch(`${API_BASE_URL}/api/complaints/stats`);
  if (!res.ok) throw new Error(`Stats fetch failed (${res.status})`);
  return res.json();
}

export async function fetchAnalyticsSummary() {
  const res = await fetch(`${API_BASE_URL}/api/complaints/analytics/summary`);
  if (!res.ok) throw new Error(`Analytics fetch failed (${res.status})`);
  return res.json();
}

export async function seedDemoComplaints(token) {
  const res = await fetch(`${API_BASE_URL}/api/complaints/seed-demo`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Demo seeding failed (${res.status})`);
  }
  return res.json();
}

export async function adminLogin(username, password) {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Login failed (${res.status})`);
  }
  return res.json();
}

export async function verifyAdminToken(token) {
  const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Session expired");
  return res.json();
}

export async function updateComplaintStatus(
  complaintId,
  { status, admin_notes, after_image },
  token
) {
  const fd = new FormData();
  fd.append("status", status);
  if (admin_notes !== undefined && admin_notes !== null) {
    fd.append("admin_notes", admin_notes);
  }
  if (after_image) {
    fd.append("after_image", after_image);
  }

  const res = await fetch(`${API_BASE_URL}/api/complaints/${complaintId}/status`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: fd,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Status update failed (${res.status})`);
  }
  return res.json();
}
