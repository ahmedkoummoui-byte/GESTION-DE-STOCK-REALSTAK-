export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function initials(name) {
  return String(name).split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

export function formatDate(value, options = { day: "2-digit", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("fr-FR", options).format(new Date(value));
}

export function formatDateTime(value) {
  return `${formatDate(value, { day: "2-digit", month: "short" })} · ${new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value))}`;
}

export function rolePermissions(user) {
  return user.role === "Administratrice"
    ? ["Créer des produits et des unités, gérer les services", "Enregistrer les entrées, sorties et ajustements", "Annuler une opération et archiver les produits sans stock", "Consulter les utilisateurs et l'historique complet"]
    : ["Consulter le catalogue et les niveaux de stock", "Enregistrer les consommations de son service"];
}
