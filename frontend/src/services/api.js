const API_BASE_URL =
  import.meta.env.VITE_BACKEND_URL || "http://localhost:8000/api";

export async function fetchComplaints() {
  const response = await fetch(`${API_BASE_URL}/complaints/`);
  if (!response.ok) {
    throw new Error("Failed to fetch complaints");
  }
  return response.json();
}

export async function submitComplaint(formData) {
  const response = await fetch(`${API_BASE_URL}/complaints/`, {
    method: "POST",
    body: formData,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "Failed to submit complaint");
  }
  return response.json();
}
