export const API_BASE = "https://freepos-api.lukakrivosic100.workers.dev";

export async function apiRequest(path, { method = "GET", body, token = localStorage.getItem("freepos_token") } = {}) {
  const response = await fetch(API_BASE + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "FreePOS could not connect to the server.");
  return data;
}

export async function ownerLogin(password) {
  return apiRequest("/auth/login", { method: "POST", body: { password }, token: "" });
}
