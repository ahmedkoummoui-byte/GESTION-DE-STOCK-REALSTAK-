import { ART_PALETTES } from "../config.mjs";
import { escapeHtml, formatDate, formatDateTime, initials, rolePermissions } from "./presentation.mjs";
import { renderTemplate } from "./template-renderer.mjs";

const icon = (name, className = "") => renderTemplate("icon", { name, className });
const brand = () => renderTemplate("brand");

export function renderConnectionState(app, appReady, appError) {
  if (!appReady) {
    app.innerHTML = renderTemplate("connection-loading");
    return;
  }
  if (appError) app.innerHTML = renderTemplate("connection-error", { error: appError });
}

export function renderEntryPage(summary) {
  return renderTemplate("entry", {
    brand: brand(),
    arrowsIcon: icon("arrows"),
    productCount: summary.productCount,
    lowStockCount: summary.lowStockCount
  });
}

export function renderSignInPage(setupRequired, errorMessage = "", authMode = "login", services = [], authState = {}) {
  let form;
  let authSwitch = "";
  if (authMode === "signup") {
    const serviceOptions = services.map((service) =>
      `<option value="${escapeHtml(service.id)}">${escapeHtml(service.name)}</option>`
    ).join("");
    form = renderTemplate("signup-form", {
      error: errorMessage,
      serviceOptions,
      email: authState.email || "",
      switchButton: setupRequired
        ? '<button class="secondary-button" type="button" data-action="show-login">Configurer le responsable</button>'
        : '<button class="secondary-button" type="button" data-action="show-login">Se connecter</button>'
    });
  } else if (setupRequired) {
    form = renderTemplate("setup-form", { error: errorMessage });
    authSwitch = '<span>Vous n’avez pas de compte ?</span> <button type="button" data-action="show-signup">Créer un compte</button>';
  } else {
    form = renderTemplate("signin-form", {
      error: errorMessage,
      email: authState.email || "",
      switchButton: '<button class="secondary-button" type="button" data-action="show-signup">Créer un compte</button>'
    });
  }
  return renderTemplate("signin", {
    brand: brand(),
    title: authMode === "signup"
      ? "Créer votre compte"
      : setupRequired
        ? "Configurer le responsable"
        : "Bon retour",
    description: setupRequired
      ? authMode === "signup"
        ? "Renseignez vos informations pour rejoindre un service."
        : "Le premier compte administrateur sera créé de façon sécurisée."
      : authMode === "signup"
        ? "Renseignez vos informations pour rejoindre un service."
        : "Connectez-vous pour accéder à votre espace de stock.",
    authMode,
    form,
    authSwitch,
    authNotice: authState.notice
      ? `<p class="auth-success" role="status">${escapeHtml(authState.notice)}</p>`
      : ""
  });
}

export function renderAuthenticatedPage(page, state) {
  const pageLabels = {
    dashboard: "Vue d’ensemble",
    products: "Produits",
    movements: "Mouvements",
    visualization: "Flux visuel",
    users: "Utilisateurs",
    profile: "Mon profil"
  };
  const content = renderPage(page, state);
  return renderTemplate("shell", {
    menuClass: state.menuOpen ? "open" : "",
    brand: brand(),
    navigation: renderNavigation(page, state.currentUser),
    avatar: state.currentUser.initials || initials(state.currentUser.name),
    userName: state.currentUser.name,
    userRole: state.currentUser.role,
    logoutIcon: icon("logout"),
    menuIcon: icon("menu"),
    pageLabel: pageLabels[page] || pageLabels.dashboard,
    today: formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" }),
    firstName: state.currentUser.name.split(" ")[0],
    content,
    modal: state.modalOpen ? renderModal(state) : ""
  });
}

export function renderOperationLine(products, units, productId = "") {
  const options = products.map((product) => {
    const unit = units.find((item) => item.name === product.unit);
    return renderTemplate("product-option", {
      id: product.id,
      decimals: unit?.allowsDecimals ? "true" : "false",
      selected: productId === product.id ? "selected" : "",
      label: `${product.code} — ${product.name} (${product.quantity} ${product.unit})`
    });
  }).join("");
  return renderTemplate("operation-line", { options });
}

export function renderFallback(name) {
  return renderTemplate(name);
}

function renderNavigation(activePage, user) {
  const items = [
    ["dashboard", "Vue d’ensemble", "grid"],
    ["products", "Produits", "box"],
    ["movements", "Mouvements", "arrows"],
    ["visualization", "Flux visuel", "chart"]
  ];
  if (user.role === "Administratrice") items.push(["users", "Utilisateurs", "users"]);
  return items.map(([page, label, iconName]) => renderTemplate("nav-item", {
    active: activePage === page ? "active" : "",
    page,
    label,
    icon: icon(iconName),
    badge: ""
  })).join("");
}

function renderPage(page, state) {
  const pages = {
    dashboard: renderDashboard,
    products: renderProducts,
    movements: renderMovements,
    visualization: renderVisualization,
    users: renderUsers,
    profile: renderProfile
  };
  return (pages[page] || renderDashboard)(state);
}

function renderDashboard({ data, currentUser }) {
  const lowProducts = data.products.filter((item) => item.quantity <= item.minimum);
  const visibleMovements = currentUser.role === "Administratrice"
    ? data.movements
    : data.movements.filter((movement) => movement.service === currentUser.service);
  const latest = [...visibleMovements].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const categories = [...new Set(data.products.map((product) => product.category))];
  const categoryTotals = categories.map((name) => ({
    name,
    count: data.products.filter((product) => product.category === name).length
  }));
  const maxStock = Math.max(1, ...categoryTotals.map((item) => item.count));
  const now = new Date();
  const operationsThisMonth = new Set(data.movements
    .filter((item) => {
      const date = new Date(item.date);
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    })
    .map((item) => item.id)).size;
  const stats = [
    ["Références produits", data.products.length, "articles suivis", "box", ""],
    ["Produits disponibles", data.products.filter((item) => item.quantity > 0).length, "références avec du stock", "chart", "blue"],
    ["Alertes de stock", lowProducts.length, "sous le seuil minimum", "alert", "warning"],
    ["Opérations ce mois", operationsThisMonth, "mouvements tracés", "arrows", ""]
  ].map(([label, value, note, iconName, variant]) => renderTemplate("stat-card", {
    label, value, note, variant, icon: icon(iconName)
  })).join("");
  const categoryRows = categoryTotals.map((item) => renderTemplate("category-row", {
    name: item.name,
    count: item.count,
    plural: item.count > 1 ? "s" : "",
    width: Math.max(3, Math.round(item.count / maxStock * 100))
  })).join("");
  const lowStockItems = lowProducts.length
    ? lowProducts.slice(0, 4).map((product) => renderTemplate("low-stock-item", {
      icon: productIcon(product),
      name: product.name,
      minimum: product.minimum,
      quantity: product.quantity,
      unit: product.unit
    })).join("")
    : renderTemplate("empty-state", { message: "Tous les stocks sont au-dessus de leur seuil." });
  const latestMovements = latest.length
    ? latest.map((movement) => renderMovementRow(movement, data.products, false, true)).join("")
    : renderTemplate("empty-table-row", { colspan: 7, message: "Aucune opération enregistrée." });

  return renderTemplate("dashboard", {
    addIcon: icon("plus"),
    stats,
    categoryRows,
    lowStockClass: lowProducts.length ? "status-low" : "status-ok",
    lowStockCount: lowProducts.length,
    lowStockPlural: lowProducts.length > 1 ? "s" : "",
    lowStockItems,
    latestMovements
  });
}

function renderProducts({ data, currentUser, productSearch, productCategory }) {
  const categories = ["Toutes les catégories", ...data.categories.map((category) => category.name)];
  const filtered = data.products.filter((product) => {
    const searchMatch = `${product.name} ${product.code} ${product.category}`.toLowerCase().includes(productSearch.toLowerCase());
    return searchMatch && (productCategory === "Toutes les catégories" || product.category === productCategory);
  });
  const adminAction = currentUser.role === "Administratrice"
    ? renderTemplate("products-admin-action", { addIcon: icon("plus") })
    : "";
  const notice = currentUser.role !== "Administratrice"
    ? renderTemplate("products-notice", { shieldIcon: icon("shield") })
    : "";
  const categoryOptions = categories.map((category) => renderTemplate("category-option", {
    name: category,
    selected: category === productCategory ? "selected" : ""
  })).join("");
  const rows = filtered.length
    ? filtered.map((product) => {
      const [statusLabel, status] = stockStatus(product);
      const archiveAction = currentUser.role === "Administratrice"
        ? renderTemplate("archive-product-action", {
          id: product.id,
          disabled: product.quantity > 0 ? "disabled" : "",
          title: product.quantity > 0 ? "Ramenez d’abord le stock à zéro." : "Annuler le lancement et archiver ce produit."
        })
        : "";
      return renderTemplate("product-row", {
        product: renderProductCell(product),
        location: product.location || "—",
        quantity: product.quantity,
        unit: product.unit,
        minimum: product.minimum,
        createdAt: formatDate(product.createdAt),
        status,
        statusLabel,
        id: product.id,
        archiveAction
      });
    }).join("")
    : renderTemplate("empty-table-row", { colspan: 7, message: "Aucun produit ne correspond à la recherche." });
  return renderTemplate("products", {
    adminAction,
    notice,
    count: filtered.length,
    plural: filtered.length !== 1 ? "s" : "",
    searchIcon: icon("search"),
    search: productSearch,
    categories: categoryOptions,
    rows
  });
}

function renderMovements({ data, currentUser, movementSearch }) {
  const isAdmin = currentUser.role === "Administratrice";
  const visible = currentUser.role === "Administratrice"
    ? data.movements
    : data.movements.filter((movement) => movement.service === currentUser.service);
  const filtered = [...visible].sort((a, b) => new Date(b.date) - new Date(a.date)).filter((movement) => {
    const product = data.products.find((item) => item.id === movement.productId);
    const haystack = `${movement.id} ${movement.cancellationId || ""} ${movement.cancelsOperationId || ""} ${movement.service} ${movement.user} ${movement.reason || ""} ${movement.productName || product?.name || ""} ${movement.productCode || product?.code || ""} ${movement.type}`.toLowerCase();
    return haystack.includes(movementSearch.toLowerCase());
  });
  const operationCount = new Set(filtered.map((item) => item.id)).size;
  const archivedProductOperations = new Set(data.movements
    .filter((movement) => !data.products.some((product) => product.id === movement.productId))
    .map((movement) => movement.id));
  const rows = filtered.length
    ? filtered.map((movement) => renderMovementRow(
      movement,
      data.products,
      isAdmin,
      false,
      !archivedProductOperations.has(movement.id)
    )).join("")
    : renderTemplate("empty-table-row", { colspan: 9, message: "Aucun mouvement trouvé." });
  return renderTemplate("movements", {
    downloadIcon: icon("download"),
    addIcon: icon("plus"),
    count: operationCount,
    plural: operationCount !== 1 ? "s" : "",
    searchIcon: icon("search"),
    search: movementSearch,
    rows
  });
}

function renderUsers({ data, currentUser }) {
  const rows = data.users.map((user) => renderTemplate("user-row", {
    initials: user.initials || initials(user.name),
    name: user.name,
    status: user.id === currentUser.id ? "Compte connecté" : "Compte actif",
    service: user.service,
    email: user.email,
    role: user.role,
    permissions: user.role === "Administratrice"
      ? "Gestion complète du catalogue et des opérations"
      : "Consultation et enregistrement des consommations"
  })).join("");
  return renderTemplate("users", {
    addIcon: icon("plus"),
    shieldIcon: icon("shield"),
    count: data.users.length,
    rows
  });
}

function renderProfile({ currentUser }) {
  const permissions = rolePermissions(currentUser).map((label) => renderTemplate("permission", {
    icon: icon("check"),
    label
  })).join("");
  return renderTemplate("profile", {
    logoutIcon: icon("logout"),
    shieldIcon: icon("shield"),
    initials: currentUser.initials || initials(currentUser.name),
    name: currentUser.name,
    role: currentUser.role,
    email: currentUser.email,
    service: currentUser.service,
    id: currentUser.id,
    permissions
  });
}

function renderVisualization({ data, artSeed, artParams }) {
  const available = data.products.filter((product) => product.quantity > 0).length;
  const palettes = ART_PALETTES.map((palette) => {
    const selected = artParams.color.toLowerCase() === palette.color;
    return renderTemplate("palette", {
      selected: selected ? "selected" : "",
      color: palette.color,
      name: palette.name,
      pressed: String(selected)
    });
  }).join("");
  return renderTemplate("visualization", {
    available,
    seed: artSeed,
    productCount: data.products.length,
    particles: artParams.particles,
    speed: artParams.speed,
    speedLabel: `${artParams.speed.toFixed(1)}×`,
    scale: artParams.scale,
    color: artParams.color,
    palettes,
    directionPressed: String(artParams.direction < 0),
    directionLabel: artParams.direction > 0 ? "Horaire" : "Antihoraire",
    arrowsIcon: icon("arrows"),
    downloadIcon: icon("download")
  });
}

function renderModal({ modalOpen, data, currentUser, artSeed }) {
  if (modalOpen === "product") {
    const units = data.units.map((unit) => renderTemplate("product-option", {
      id: unit.id,
      decimals: String(unit.allowsDecimals),
      selected: "",
      label: unit.name
    })).join("");
    const categories = data.categories.map((category) => renderTemplate("category-option", {
      name: category.name,
      selected: ""
    })).join("");
    return renderTemplate("modal-shell", {
      title: "Ajouter un produit",
      description: "Créez une nouvelle référence pour le stock.",
      body: renderTemplate("product-modal-body", { units, categories })
    });
  }
  if (modalOpen === "user") {
    const services = data.services.map((service) => renderTemplate("service-option", service)).join("");
    return renderTemplate("modal-shell", {
      title: "Créer un compte",
      description: "Attribuez un rôle fixe et un service.",
      body: renderTemplate("user-modal-body", { services })
    });
  }
  if (modalOpen !== "movement" && typeof modalOpen !== "object") return "";

  const selectedProductId = typeof modalOpen === "object" ? modalOpen.productId : "";
  const isAdmin = currentUser.role === "Administratrice";
  const types = (isAdmin ? ["Entrée", "Consommation", "Ajustement"] : ["Consommation"])
    .map((label) => renderTemplate("movement-type", { label })).join("");
  const services = data.services.map((service) => renderTemplate("service-option", service)).join("");
  const serviceItems = data.services.map((service) => renderTemplate("service-management-item", {
    id: service.id,
    name: service.name
  })).join("");
  const ownServiceId = data.services.find((service) => service.name === currentUser.service)?.id || "";
  const serviceField = isAdmin
    ? renderTemplate("movement-service-admin", { services, serviceItems })
    : renderTemplate("movement-service-user", { service: currentUser.service, serviceId: ownServiceId });
  const dateTime = formatDateTime(new Date());
  const operationLine = renderOperationLine(data.products, data.units, selectedProductId);
  return renderTemplate("modal-shell", {
    title: "Enregistrer une opération",
    description: "La quantité disponible sera actualisée immédiatement.",
    body: renderTemplate("movement-modal-body", {
      types,
      serviceField,
      dateTime,
      operationLine,
      serviceItems,
      addIcon: icon("plus")
    })
  });
}

function renderMovementRow(movement, products, isAdmin, isDashboard = false, canCancel = true) {
  const product = products.find((item) => item.id === movement.productId);
  const typeClass = movement.type === "Entrée" ? "tag-entry" : movement.type === "Consommation" ? "tag-exit" : "tag-adjustment";
  const cancellationStatus = movement.cancelledAt
    ? renderTemplate("cancellation-status", {
      date: formatDateTime(movement.cancelledAt),
      operationId: movement.cancellationId ? movement.cancellationId.toUpperCase() : ""
    })
    : "";
  const actions = isAdmin && canCancel && !movement.cancelledAt && !movement.cancelsOperationId && movement.line === 1
    ? renderTemplate("cancel-operation-action", { id: movement.id })
    : "";
  const template = isDashboard ? "dashboard-movement-row" : "movement-row";
  return renderTemplate(template, {
    operationId: movement.id.toUpperCase(),
    product: product ? renderProductCell(product) : "Produit supprimé",
    typeClass,
    type: movement.type,
    quantityClass: movement.quantity > 0 ? "qty-positive" : "qty-negative",
    quantity: `${movement.quantity > 0 ? "+" : ""}${movement.quantity} ${product?.unit || ""}`,
    service: movement.service,
    user: movement.user,
    reason: movement.reason || "—",
    date: formatDateTime(movement.date),
    cancellationStatus,
    actions
  });
}

function renderProductCell(product) {
  return renderTemplate("product-cell", {
    icon: productIcon(product),
    name: product.name,
    code: product.code,
    category: product.category
  });
}

function productIcon(product) {
  return icon(product.category === "Liquides" ? "bottle" : "box");
}

function stockStatus(product) {
  if (product.quantity <= 0) return ["Rupture", "status-out"];
  if (product.quantity <= product.minimum) return ["Stock bas", "status-low"];
  return ["Disponible", "status-ok"];
}
