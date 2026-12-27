import { API_ENDPOINT } from "./config.mjs";

let csrfToken = "";

export function updateCsrfToken(token) {
  if (typeof token === "string" && token !== "") {
    csrfToken = token;
  }
}

export async function apiRequest(action, options = {}) {
  const method = options.method || "GET";
  const headers = createHeaders(method);
  const response = await fetch(`${API_ENDPOINT}?action=${encodeURIComponent(action)}`, {
    method,
    credentials: "same-origin",
    headers,
    body: method === "GET" ? undefined : JSON.stringify(options.body || {})
  });
  const payload = await parseResponse(response);
  updateCsrfToken(payload.csrf);
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `La requête a échoué (${response.status}).`);
  }
  return payload;
}

function createHeaders(method) {
  const headers = { Accept: "application/json" };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = csrfToken;
  }
  return headers;
}

async function parseResponse(response) {
  try {
    return await response.json();
  } catch {
    throw new Error("Le serveur a renvoyé une réponse invalide. Vérifiez PHP et l’API.");
  }
}
