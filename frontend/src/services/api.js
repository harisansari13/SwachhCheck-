const API = import.meta.env.VITE_BACKEND_URL || "/api";

export async function analyzeImage(file) {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${API}/ai/analyze`, { method: "POST", body: fd });
  if (!res.ok) throw new Error(`Analysis failed (${res.status})`);
  return res.json();
}

export async function submitComplaint(formData) {
  const res = await fetch(`${API}/complaints/`, {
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
    if (v) params.append(k, v);
  });
  const qs = params.toString();
  const res = await fetch(`${API}/complaints/${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(`Fetch complaints failed (${res.status})`);
  return res.json();
}

export async function trackComplaint(trackingId) {
  const res = await fetch(`${API}/complaints/track/${encodeURIComponent(trackingId)}`);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Tracking failed (${res.status})`);
  }
  return res.json();
}

export async function fetchStats() {
  const res = await fetch(`${API}/complaints/stats`);
  if (!res.ok) throw new Error(`Stats fetch failed (${res.status})`);
  return res.json();
}

export async function adminLogin(username, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(`Login failed (${res.status})`);
  return res.json();
}
