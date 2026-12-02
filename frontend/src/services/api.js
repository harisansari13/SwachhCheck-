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
const RECENT_IDS_KEY = "swachhcheck_recent_tracking_ids";
const TRANSIENT_STATUS_CODES = new Set([502, 503, 504]);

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

export function getRecentTrackingIds() {
  try {
    const raw = localStorage.getItem(RECENT_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentTrackingId(trackingId) {
  if (!trackingId) return;
  try {
    const clean = String(trackingId).trim().toUpperCase();
    if (!clean) return;
    const current = getRecentTrackingIds().filter((id) => id !== clean);
    const next = [clean, ...current].slice(0, 6);
    localStorage.setItem(RECENT_IDS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
}

/**
 * Resilient fetch wrapper with timeout + 1 smart retry on transient network or 502-504 errors.
 */
async function fetchWithRetry(url, options = {}, { timeoutMs = 22000, retries = 1 } = {}) {
  let attempt = 0;

  while (attempt <= retries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (TRANSIENT_STATUS_CODES.has(response.status) && attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 850));
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err?.name === "AbortError";
      if (attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 850));
        continue;
      }
      if (isAbort) {
        throw new Error("Request timed out. The server may be waking up—please retry.");
      }
      throw new Error("Network connection failed. Please check your internet or backend server.");
    }
  }
  throw new Error("Unable to complete request.");
}

async function parseErrorMessage(res, fallbackPrefix) {
  const err = await res.json().catch(() => null);
  if (err?.detail) {
    return typeof err.detail === "string" ? err.detail : fallbackPrefix;
  }
  if (res.status === 401) return "Session expired or invalid credentials. Please sign in again.";
  if (res.status === 404) return "Requested record was not found.";
  if (res.status >= 500) return "Server error occurred. Please try again in a moment.";
  return `${fallbackPrefix} (${res.status})`;
}

export async function analyzeImage(file) {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/ai/analyze`,
    { method: "POST", body: fd },
    { timeoutMs: 30000, retries: 1 }
  );
  if (!res.ok) throw new Error(await parseErrorMessage(res, "AI image analysis failed"));
  return res.json();
}

export async function submitComplaint(formData) {
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/complaints/`,
    { method: "POST", body: formData },
    { timeoutMs: 30000, retries: 1 }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Complaint submission failed"));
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
  const token = getAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetchWithRetry(`${API_BASE_URL}/api/complaints/${qs ? `?${qs}` : ""}`, {
    headers,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Could not load complaints"));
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
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/complaints/export/csv${qs ? `?${qs}` : ""}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "CSV export failed"));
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
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/complaints/track/${encodeURIComponent(trackingId)}`
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(await parseErrorMessage(res, "Could not fetch tracking status"));
  }
  return res.json();
}

export async function fetchStats() {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/complaints/stats`);
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Stats fetch failed"));
  return res.json();
}

export async function fetchAnalyticsSummary() {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/complaints/analytics/summary`);
  if (!res.ok) throw new Error(await parseErrorMessage(res, "Analytics fetch failed"));
  return res.json();
}

export async function seedDemoComplaints(token) {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/complaints/seed-demo`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Demo seeding failed"));
  }
  return res.json();
}

export async function adminLogin(username, password) {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Login failed"));
  }
  return res.json();
}

export async function verifyAdminToken(token) {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/auth/me`, {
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

  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/complaints/${complaintId}/status`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: fd,
    },
    { timeoutMs: 30000, retries: 1 }
  );

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Status update failed"));
  }
  return res.json();
}

// ── Municipal Tax ("Nul Patti" & "Ghar Patti") APIs ───────────────────────────

export async function lookupTaxAccounts(query) {
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/tax/lookup?query=${encodeURIComponent(query)}`
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Tax account lookup failed"));
  }
  return res.json();
}

export async function fetchPublicTaxStats() {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/tax/stats/public`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not load tax statistics"));
  }
  return res.json();
}

export async function createTaxOrder({ property_id, tax_type }, idempotencyKey) {
  const headers = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }
  const res = await fetchWithRetry(`${API_BASE_URL}/api/tax/create-order`, {
    method: "POST",
    headers,
    body: JSON.stringify({ property_id, tax_type }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not initiate tax payment order"));
  }
  return res.json();
}

export async function verifyTaxPayment(payload, idempotencyKey) {
  const headers = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/tax/verify-payment`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
    { timeoutMs: 25000, retries: 1 }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Payment verification failed"));
  }
  return res.json();
}

export async function fetchTaxReceipt(receiptNo) {
  const res = await fetchWithRetry(
    `${API_BASE_URL}/api/tax/receipt/${encodeURIComponent(receiptNo)}`
  );
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(await parseErrorMessage(res, "Receipt lookup failed"));
  }
  return res.json();
}

export async function fetchTaxAdminSummary(token) {
  const res = await fetchWithRetry(`${API_BASE_URL}/api/tax/admin/summary`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Could not load municipal tax summary"));
  }
  return res.json();
}
