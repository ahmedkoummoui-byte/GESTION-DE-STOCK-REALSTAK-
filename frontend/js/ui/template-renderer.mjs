const TEMPLATE_URL = "frontend/templates/app.html";
const templates = new Map();

export async function loadTemplates() {
  const response = await fetch(TEMPLATE_URL, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`Impossible de charger les modèles HTML (${response.status}).`);
  }

  const source = await response.text();
  const parsed = new DOMParser().parseFromString(source, "text/html");
  for (const template of parsed.querySelectorAll("template[data-template]")) {
    const name = template.dataset.template;
    if (templates.has(name)) throw new Error(`Modèle HTML dupliqué : ${name}.`);
    templates.set(name, template.innerHTML.trim());
  }
  if (templates.size === 0) throw new Error("Aucun modèle HTML n’a été chargé.");
}

export function renderTemplate(name, values = {}) {
  const source = templates.get(name);
  if (!source) throw new Error(`Modèle HTML introuvable : ${name}.`);

  const withRawFragments = source.replace(/<!--\{\{\{(\w+)\}\}\}-->/g, (placeholder, key) =>
    String(values[key] ?? "")
  );
  return withRawFragments.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (placeholder, rawKey, textKey) => {
    const key = rawKey || textKey;
    const value = values[key] ?? "";
    return rawKey ? String(value) : escapeHtml(value);
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
