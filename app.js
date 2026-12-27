import { apiRequest, updateCsrfToken } from "./frontend/js/api-client.mjs";
import { DEFAULT_ART_PARAMS, DEFAULT_ART_SEED } from "./frontend/js/config.mjs";
import { validateOperationDraft } from "./frontend/js/domain/operations.mjs";
import { formatDateTime } from "./frontend/js/ui/presentation.mjs";
import { loadTemplates, renderTemplate } from "./frontend/js/ui/template-renderer.mjs";
import {
  renderAuthenticatedPage,
  renderConnectionState,
  renderEntryPage,
  renderFallback,
  renderOperationLine,
  renderSignInPage
} from "./frontend/js/ui/views.mjs";

const app = document.querySelector("#app");

let data = { products: [], movements: [], users: [], categories: [], units: [], services: [] };
let activePage = "dashboard";
let showSignIn = false;
let authMode = "login";
let authEmail = "";
let authNotice = "";
let forceLoginAfterSignup = false;
let productSearch = "";
let productCategory = "Toutes les catégories";
let movementSearch = "";
let modalOpen = false;
let menuOpen = false;
let toastTimer;
let currentUser = null;
let publicSummary = { productCount: 0, lowStockCount: 0 };
let setupRequired = false;
let appError = "";
let appReady = false;
let artInstance = null;
let artSeed = DEFAULT_ART_SEED;
let artParams = { ...DEFAULT_ART_PARAMS };
let artDataSignature = "";
let artPointer = null;
let soundscapeScene = null;

window.addEventListener("pointermove", (event) => {
  artPointer = { x: event.clientX, y: event.clientY };
});
window.addEventListener("pointerleave", () => { artPointer = null; });
window.addEventListener("blur", () => { artPointer = null; });

function showToast(message) {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  region.innerHTML = renderTemplate("toast", { message });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => region.remove(), 3200);
}

function applyBootstrap(payload) {
  data = payload.data;
  currentUser = payload.user;
  setupRequired = payload.setupRequired;
  publicSummary = payload.summary;
  updateCsrfToken(payload.csrf);
  appReady = true;
  appError = "";
  showSignIn = !currentUser && showSignIn;
}

async function refreshBootstrap() {
  const payload = await apiRequest("bootstrap");
  applyBootstrap(payload);
  render();
}

function render() {
  destroySoundscapeOrb();
  if (!appReady || appError) {
    renderConnectionState(app, appReady, appError);
    return;
  }
  if (!currentUser) {
    const background = document.querySelector("#app-background");
    if (showSignIn) {
      if (artInstance) {
        artInstance.remove();
        artInstance = null;
      }
      artDataSignature = "";
      if (background) {
        background.replaceChildren();
        background.hidden = true;
      }
      app.innerHTML = renderSignInPage(setupRequired && !forceLoginAfterSignup, "", authMode, data.services, {
        email: authEmail,
        notice: authNotice
      });
      return;
    }
    if (background) background.hidden = false;
    app.innerHTML = renderEntryPage(publicSummary);
    const signature = JSON.stringify(data.products.map((product) => [product.id, product.quantity, product.minimum]));
    if (signature !== artDataSignature) initializeArtwork();
    initializeSoundscapeOrb();
    return;
  }
  const background = document.querySelector("#app-background");
  if (background) background.hidden = false;
  currentUser = data.users.find((user) => user.id === currentUser.id) || currentUser;
  if (activePage === "users" && currentUser.role !== "Administratrice") activePage = "dashboard";
  app.innerHTML = renderAuthenticatedPage(activePage, {
    data,
    currentUser,
    menuOpen,
    modalOpen,
    artSeed,
    artParams,
    productSearch,
    productCategory,
    movementSearch
  });
  if (modalOpen === "product") updateProductQuantitySteps(app.querySelector("#product-form"));
  if (modalOpen === "movement" || (modalOpen && typeof modalOpen === "object")) {
    updateOperationForm(app.querySelector("#movement-form"));
  }
  if (modalOpen === "user") updateUserServiceRequirement(app.querySelector("#user-form"));
  const signature = JSON.stringify(data.products.map((product) => [product.id, product.quantity, product.minimum]));
  if (signature !== artDataSignature) initializeArtwork();
  if (activePage === "visualization") initializeSoundscapeOrb();
}

function setArtSeed(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 2147483647) {
    showToast("La graine doit être un entier entre 1 et 2 147 483 647.");
    return;
  }
  artSeed = parsed;
  const seedLarge = document.querySelector("#art-seed-large");
  const seedInput = document.querySelector("#art-seed-input");
  if (seedLarge) seedLarge.textContent = String(artSeed);
  if (seedInput) seedInput.value = String(artSeed);
  const visualizationSeed = document.querySelector("#visualization-seed");
  if (visualizationSeed) visualizationSeed.textContent = String(artSeed);
  initializeArtwork();
}

function initializeArtwork() {
  const container = document.querySelector("#app-background");
  if (!container) return;
  if (artInstance) {
    artInstance.remove();
    artInstance = null;
  }
  if (!window.p5) {
    container.innerHTML = renderFallback("art-fallback");
    artDataSignature = JSON.stringify(data.products.map((product) => [product.id, product.quantity, product.minimum]));
    return;
  }
  const products = data.products.map((product) => ({ ...product }));
  const seed = artSeed;
  const params = { ...artParams };
  artInstance = new window.p5((p) => {
    let particles = [];
    let anchors = [];
    let width = 0;
    let height = 0;

    function createParticles() {
      particles = Array.from({ length: params.particles }, () => ({
        x: p.random(width),
        y: p.random(height),
        age: p.random(0, 180)
      }));
    }

    function createAnchors() {
      anchors = products.map((product, index) => {
        const angle = (index / Math.max(products.length, 1)) * p.TWO_PI - p.HALF_PI;
        const ring = Math.min(width, height) * (products.length > 5 ? 0.30 : 0.26);
        const stockSize = Math.min(13, 4 + Math.sqrt(Math.max(product.quantity, 0)) * 1.15);
        return {
          x: width / 2 + Math.cos(angle) * ring,
          y: height / 2 + Math.sin(angle) * ring,
          radius: stockSize,
          low: product.quantity <= product.minimum
        };
      });
    }

    p.setup = () => {
      width = Math.max(container.clientWidth || window.innerWidth, 320);
      height = Math.max(container.clientHeight || window.innerHeight, 360);
      p.createCanvas(width, height);
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
      p.randomSeed(seed);
      p.noiseSeed(seed);
      p.background(247, 249, 246);
      createAnchors();
      createParticles();
    };

    p.draw = () => {
      p.background(247, 249, 246, 23);
      const base = p.color(artParams.color);
      const flowScale = 1 / artParams.scale;
      p.strokeWeight(1.35);
      const bounds = p.canvas.getBoundingClientRect();
      const mouseX = artPointer ? (artPointer.x - bounds.left) * width / Math.max(bounds.width, 1) : -1;
      const mouseY = artPointer ? (artPointer.y - bounds.top) * height / Math.max(bounds.height, 1) : -1;
      const mouseRadius = Math.min(220, Math.max(130, Math.min(width, height) * 0.22));
      for (const particle of particles) {
        const angle = p.noise(particle.x * flowScale, particle.y * flowScale, seed * 0.0007 + p.frameCount * 0.002) * p.TWO_PI * 2.6;
        let vx = Math.cos(angle) * artParams.direction;
        let vy = Math.sin(angle) * artParams.direction;
        const cursorDx = particle.x - mouseX;
        const cursorDy = particle.y - mouseY;
        const cursorDistance = Math.sqrt(cursorDx * cursorDx + cursorDy * cursorDy);
        if (mouseX >= 0 && mouseY >= 0 && cursorDistance < mouseRadius) {
          const influence = Math.pow(1 - cursorDistance / mouseRadius, 2);
          const safeDistance = Math.max(cursorDistance, 1);
          const curl = influence * 2.6 * artParams.direction;
          vx += -cursorDy / safeDistance * curl + cursorDx / safeDistance * influence * 0.55;
          vy += cursorDx / safeDistance * curl + cursorDy / safeDistance * influence * 0.55;
        }
        let nearest = null;
        let nearestDistance = Infinity;
        for (const anchor of anchors) {
          const dx = anchor.x - particle.x;
          const dy = anchor.y - particle.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = { dx, dy, distance, anchor };
          }
        }
        if (nearest && nearest.distance < Math.min(width, height) * 0.34) {
          const pull = (1 - nearest.distance / (Math.min(width, height) * 0.34)) * 0.55;
          vx += nearest.dx / Math.max(nearest.distance, 1) * pull;
          vy += nearest.dy / Math.max(nearest.distance, 1) * pull;
        }
        const magnitude = Math.sqrt(vx * vx + vy * vy) || 1;
        const nextX = particle.x + vx / magnitude * artParams.speed * 1.5;
        const nextY = particle.y + vy / magnitude * artParams.speed * 1.5;
        const isLow = nearest && nearest.anchor.low && nearest.distance < 30;
        const color = isLow ? p.color("#c38a3f") : base;
        color.setAlpha(p.map(particle.age, 0, 180, 205, 48));
        p.stroke(color);
        p.line(particle.x, particle.y, nextX, nextY);
        particle.x = nextX;
        particle.y = nextY;
        particle.age += artParams.speed;
        if (particle.age > 180 || particle.x < 0 || particle.x > width || particle.y < 0 || particle.y > height) {
          particle.x = p.random(width);
          particle.y = p.random(height);
          particle.age = 0;
        }
      }
      for (const anchor of anchors) {
        p.noFill();
        p.stroke(anchor.low ? p.color(195, 138, 63, 145) : p.color(68, 116, 87, 100));
        p.strokeWeight(1);
        p.circle(anchor.x, anchor.y, anchor.radius * 3.2);
        p.noStroke();
        p.fill(anchor.low ? "#c38a3f" : artParams.color);
        p.circle(anchor.x, anchor.y, anchor.radius);
      }
    };

    p.windowResized = () => {
      width = Math.max(container.clientWidth || window.innerWidth, 320);
      height = Math.max(container.clientHeight || window.innerHeight, 360);
      p.resizeCanvas(width, height);
      p.background(247, 249, 246);
      createAnchors();
      createParticles();
    };
  }, container);
  artDataSignature = JSON.stringify(data.products.map((product) => [product.id, product.quantity, product.minimum]));
}

function destroySoundscapeOrb() {
  if (!soundscapeScene) return;
  cancelAnimationFrame(soundscapeScene.frame);
  window.removeEventListener("resize", soundscapeScene.resize);
  soundscapeScene.timelines.forEach((timeline) => {
    if (timeline.scrollTrigger) timeline.scrollTrigger.kill();
    timeline.kill();
  });
  soundscapeScene.geometry.dispose();
  soundscapeScene.glowGeometry.dispose();
  soundscapeScene.material.dispose();
  soundscapeScene.glowMaterial.dispose();
  soundscapeScene.renderer.dispose();
  soundscapeScene.renderer.domElement.remove();
  soundscapeScene = null;
}

function initializeSoundscapeOrb() {
  const host = document.querySelector("#soundscape-canvas");
  const section = document.querySelector("#soundscape-section");
  if (!host || !section) return;

  if (!window.THREE || !window.gsap || !window.ScrollTrigger) {
    host.innerHTML = renderFallback("orb-fallback");
    return;
  }

  const THREE = window.THREE;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (error) {
    console.error("La scène Driftwave n’a pas pu initialiser WebGL.", error);
    host.innerHTML = renderFallback("webgl-fallback");
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  host.replaceChildren(renderer.domElement);
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 4.5);

  const colors = {
    traceability: new THREE.Color("#6ce0bd"),
    security: new THREE.Color("#a38cff"),
    reliability: new THREE.Color("#ffc27a")
  };
  const uniforms = {
    uTime: { value: 0 },
    uForm: { value: new THREE.Vector3(1, 0, 0) },
    uTint: { value: colors.traceability.clone() }
  };
  const vertexShader = `
    uniform float uTime;
    uniform vec3 uForm;
    varying vec3 vNormalView;
    varying vec3 vViewPosition;
    void main() {
      float formOne = sin(position.y * 11.0 + uTime * 0.55) * cos(position.x * 8.0 - uTime * 0.28) * 0.075
        + sin(position.z * 17.0 + uTime * 0.34) * 0.025;
      float formTwo = sin(position.x * 4.2 + position.z * 3.1 + uTime * 0.22)
        * cos(position.y * 5.0 - position.x * 2.4) * 0.13;
      float formThree = sin(position.x * 7.0 + position.y * 2.0 + uTime * 0.16)
        * sin(position.z * 5.5 - position.y * 4.0) * 0.16;
      float morph = formOne * uForm.x + formTwo * uForm.y + formThree * uForm.z;
      float breath = sin(uTime * 0.72) * 0.018;
      vec3 displaced = position + normal * (morph + breath);
      vec4 viewPosition = modelViewMatrix * vec4(displaced, 1.0);
      vNormalView = normalize(normalMatrix * normal);
      vViewPosition = -viewPosition.xyz;
      gl_Position = projectionMatrix * viewPosition;
    }
  `;
  const fragmentShader = `
    uniform vec3 uTint;
    varying vec3 vNormalView;
    varying vec3 vViewPosition;
    void main() {
      vec3 normal = normalize(vNormalView);
      vec3 viewDirection = normalize(vViewPosition);
      float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.4);
      float highlight = pow(max(dot(normal, normalize(vec3(-0.45, 0.7, 0.8))), 0.0), 10.0);
      vec3 color = uTint * (0.62 + fresnel * 1.2) + vec3(1.0) * highlight * 0.32;
      gl_FragColor = vec4(color, 0.94 + fresnel * 0.06);
    }
  `;
  const geometry = new THREE.SphereGeometry(1, 112, 80);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true
  });
  const orb = new THREE.Mesh(geometry, material);
  scene.add(orb);

  const glowMaterial = new THREE.MeshBasicMaterial({
    color: colors.traceability,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.17,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const glowGeometry = new THREE.SphereGeometry(1.13, 64, 48);
  const glow = new THREE.Mesh(glowGeometry, glowMaterial);
  scene.add(glow);

  const chapters = [...section.querySelectorAll(".soundscape-chapter")];
  const currentName = section.querySelector("#soundscape-current-name");
  const currentNumber = section.querySelector("#soundscape-current-number");
  const names = ["Traçabilité totale", "Sécurité et contrôle des accès", "Fiabilité et simplicité"];
  let activeChapter = 0;
  const activateChapter = (index) => {
    if (activeChapter === index) return;
    activeChapter = index;
    chapters.forEach((chapter, chapterIndex) => {
      chapter.classList.toggle("is-active", chapterIndex === index);
      if (chapterIndex === index) {
        gsap.fromTo(chapter, { opacity: 0.5, y: 18 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", overwrite: true });
      } else {
        gsap.to(chapter, { opacity: 0.48, y: 0, duration: 0.3, overwrite: true });
      }
    });
    currentName.textContent = names[index];
    currentNumber.textContent = `PRINCIPE 0${index + 1}`;
  };

  const timelines = [];
  const addMorphTrigger = (chapterIndex, form, color) => {
    const timeline = gsap.timeline({
      scrollTrigger: {
        trigger: chapters[chapterIndex],
        start: "top 75%",
        end: "top 25%",
        scrub: 1,
        onEnter: () => activateChapter(chapterIndex),
        onEnterBack: () => activateChapter(chapterIndex),
        onLeaveBack: () => activateChapter(chapterIndex - 1)
      }
    });
    timeline.to(uniforms.uForm.value, { x: form.x, y: form.y, z: form.z, ease: "none" }, 0);
    timeline.to(uniforms.uTint.value, { r: color.r, g: color.g, b: color.b, ease: "none" }, 0);
    timeline.to(glowMaterial.color, { r: color.r, g: color.g, b: color.b, ease: "none" }, 0);
    timelines.push(timeline);
  };
  addMorphTrigger(1, { x: 0, y: 1, z: 0 }, colors.security);
  addMorphTrigger(2, { x: 0, y: 0, z: 1 }, colors.reliability);

  let width = 1;
  let height = 1;
  const resize = () => {
    width = Math.max(host.clientWidth, 1);
    height = Math.max(host.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    ScrollTrigger.refresh();
  };
  window.addEventListener("resize", resize);
  resize();

  let frame = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = (time) => {
    uniforms.uTime.value = reducedMotion ? 0 : time * 0.001;
    const breath = reducedMotion ? 1 : 1 + Math.sin(time * 0.00072) * 0.018;
    orb.scale.setScalar(breath);
    glow.scale.setScalar(1.08 + (breath - 1) * 1.8);
    orb.rotation.y = reducedMotion ? 0 : time * 0.00012;
    orb.rotation.x = reducedMotion ? 0 : Math.sin(time * 0.00019) * 0.08;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  soundscapeScene = { frame, resize, renderer, geometry, material, glowGeometry, glowMaterial, timelines };
  ScrollTrigger.refresh();
}

async function handleProductSubmit(form) {
  const fields = new FormData(form);
  const code = String(fields.get("code")).trim();
  const name = String(fields.get("name")).trim();
  const category = String(fields.get("category")).trim();
  const quantity = String(fields.get("quantity"));
  const minimum = String(fields.get("minimum"));
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const payload = await apiRequest("create-product", {
      method: "POST",
      body: {
        code,
        name,
        category,
        unitId: fields.get("unitId"),
        quantity,
        minimum,
        location: String(fields.get("location") || "").trim()
      }
    });
    applyBootstrap(payload);
    modalOpen = false;
    activePage = "products";
    render();
    showToast("Produit ajouté au catalogue.");
  } catch (error) {
    showToast(error.message);
    submitButton.disabled = false;
  }
}

async function handleUnitCreate() {
  const form = app.querySelector("#product-form");
  const nameInput = form.querySelector("#unit-name");
  const name = nameInput.value.trim();
  if (!name) {
    showToast("Saisissez le nom de la nouvelle unité.");
    nameInput.focus();
    return;
  }
  const productFields = {};
  for (const key of ["code", "name", "category", "quantity", "minimum", "location"]) {
    productFields[key] = form.elements.namedItem(key).value;
  }
  const button = form.querySelector('[data-action="create-unit"]');
  button.disabled = true;
  try {
    const payload = await apiRequest("create-unit", {
      method: "POST",
      body: {
        name,
        allowsDecimals: form.querySelector("#unit-decimals").checked
      }
    });
    applyBootstrap(payload);
    modalOpen = "product";
    render();
    const restoredForm = app.querySelector("#product-form");
    for (const [key, value] of Object.entries(productFields)) {
      restoredForm.elements.namedItem(key).value = value;
    }
    const createdUnit = data.units.find((unit) => unit.name.toLowerCase() === name.toLowerCase());
    if (createdUnit) restoredForm.elements.unitId.value = createdUnit.id;
    restoredForm.querySelector("#unit-create-panel").hidden = true;
    updateProductQuantitySteps(restoredForm);
    showToast("Unité ajoutée au catalogue.");
  } catch (error) {
    showToast(error.message);
    button.disabled = false;
  }
}

async function handleMovementSubmit(form) {
  const fields = new FormData(form);
  const type = String(fields.get("type"));
  const lineElements = [...form.querySelectorAll(".operation-line")];
  const lines = lineElements.map((line) => ({
    productId: line.querySelector('[name="productId"]').value,
    signedQuantity: line.querySelector('[name="quantity"]').value,
    quantity: line.querySelector('[name="quantity"]').value
  }));
  const reason = String(fields.get("reason") || "").trim();
  const validationError = validateOperationDraft(lines, type, reason);
  if (validationError) {
    showToast(validationError);
    return;
  }
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const payload = await apiRequest("create-operation", {
      method: "POST",
      body: {
        type,
        lines,
        serviceId: String(fields.get("serviceId") || ""),
        reason
      }
    });
    applyBootstrap(payload);
    modalOpen = false;
    render();
    showToast("Opération enregistrée et stock actualisé.");
  } catch (error) {
    showToast(error.message);
    submitButton.disabled = false;
  }
}

function movementDraft(form) {
  return {
    type: form.querySelector("#movement-type").value,
    serviceId: form.querySelector('[name="serviceId"]').value,
    reason: form.querySelector('[name="reason"]')?.value || "",
    lines: [...form.querySelectorAll(".operation-line")].map((line) => ({
      productId: line.querySelector('[name="productId"]').value,
      quantity: line.querySelector('[name="quantity"]').value
    }))
  };
}

function restoreMovementDraft(draft, selectedServiceId = draft.serviceId) {
  render();
  const form = app.querySelector("#movement-form");
  if (!form) return;
  form.querySelector("#movement-type").value = draft.type;
  const serviceSelect = form.querySelector('[name="serviceId"]');
  if (serviceSelect && [...serviceSelect.options].some((option) => option.value === selectedServiceId)) {
    serviceSelect.value = selectedServiceId;
  }
  const reason = form.querySelector('[name="reason"]');
  if (reason) reason.value = draft.reason;
  const lines = form.querySelector("#operation-lines");
  lines.innerHTML = draft.lines.map((line) => {
    const markup = renderOperationLine(data.products, data.units, line.productId);
    const container = document.createElement("div");
    container.innerHTML = markup;
    const lineElement = container.firstElementChild;
    lineElement.querySelector('[name="quantity"]').value = line.quantity;
    return lineElement.outerHTML;
  }).join("");
  updateOperationForm(form);
}

async function handleServiceCreate() {
  if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
  const form = app.querySelector("#movement-form");
  const nameInput = app.querySelector("#service-name");
  const name = nameInput.value.trim();
  if (!name) {
    showToast("Saisissez le nom du service.");
    nameInput.focus();
    return;
  }
  const draft = movementDraft(form);
  const button = app.querySelector('[data-action="create-service"]');
  button.disabled = true;
  try {
    const payload = await apiRequest("create-service", { method: "POST", body: { name } });
    applyBootstrap(payload);
    const serviceId = data.services.find((service) => service.name.toLowerCase() === name.toLowerCase())?.id || draft.serviceId;
    restoreMovementDraft(draft, serviceId);
    showToast("Service ajouté.");
  } catch (error) {
    showToast(error.message);
    button.disabled = false;
  }
}

async function handleServiceArchive(serviceId) {
  if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
  const service = data.services.find((item) => String(item.id) === String(serviceId));
  if (!service) return showToast("Ce service n’est plus disponible. Actualisez la page.");
  if (!window.confirm(`Retirer le service « ${service.name} » ? Son historique sera conservé.`)) return;
  const form = app.querySelector("#movement-form");
  const draft = movementDraft(form);
  try {
    const payload = await apiRequest("archive-service", {
      method: "POST",
      body: { serviceId }
    });
    applyBootstrap(payload);
    const selectedServiceId = draft.serviceId === serviceId ? "" : draft.serviceId;
    restoreMovementDraft(draft, selectedServiceId);
    showToast("Service retiré de la liste active. Son historique est conservé.");
  } catch (error) {
    showToast(error.message);
  }
}

async function handleProductArchive(productId) {
  if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
  const product = data.products.find((item) => item.id === productId);
  if (!product || product.quantity > 0) return showToast("Ramenez d’abord le stock à zéro.");
  if (!window.confirm(`Annuler le lancement et archiver « ${product.name} » ?`)) return;
  try {
    const payload = await apiRequest("archive-product", {
      method: "POST",
      body: { productId }
    });
    applyBootstrap(payload);
    render();
    showToast("Produit archivé. Son historique est conservé.");
  } catch (error) {
    showToast(error.message);
  }
}

async function handleOperationCancel(operationId) {
  if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
  if (!window.confirm(`Annuler l’opération ${operationId} ? Un mouvement inverse sera ajouté à l’historique.`)) return;
  try {
    const payload = await apiRequest("cancel-operation", {
      method: "POST",
      body: { operationId }
    });
    applyBootstrap(payload);
    render();
    showToast("Opération annulée par un mouvement inverse. L’historique est conservé.");
  } catch (error) {
    showToast(error.message);
  }
}

async function handleUserSubmit(form) {
  const fields = new FormData(form);
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const payload = await apiRequest("create-user", {
      method: "POST",
      body: {
        name: String(fields.get("name")).trim(),
        email: String(fields.get("email")).trim(),
        password: String(fields.get("password")),
        role: String(fields.get("role")),
        serviceId: String(fields.get("serviceId") || "")
      }
    });
    applyBootstrap(payload);
    modalOpen = false;
    activePage = "users";
    render();
    showToast("Compte créé avec succès.");
  } catch (error) {
    showToast(error.message);
    submitButton.disabled = false;
  }
}

function validateSignupForm(form) {
  const fields = {
    name: form.elements.namedItem("name"),
    email: form.elements.namedItem("email"),
    serviceId: form.elements.namedItem("serviceId"),
    password: form.elements.namedItem("password"),
    confirmPassword: form.elements.namedItem("confirmPassword")
  };
  const errors = {};
  if (!fields.name.value.trim()) errors.name = "Saisissez votre nom complet.";
  if (!fields.email.value.trim()) errors.email = "Saisissez votre adresse e-mail.";
  else if (fields.email.validity.typeMismatch) errors.email = "Saisissez une adresse e-mail valide.";
  if (!fields.serviceId.value) errors.serviceId = "Sélectionnez votre service.";
  if (fields.password.value.length < 12) errors.password = "Le mot de passe doit contenir au moins 12 caractères.";
  if (!fields.confirmPassword.value) errors.confirmPassword = "Confirmez votre mot de passe.";
  else if (fields.password.value !== fields.confirmPassword.value) {
    errors.confirmPassword = "Les mots de passe ne correspondent pas.";
  }

  for (const [name, message] of Object.entries(errors)) {
    const error = form.querySelector(`[data-error-for="${name}"]`);
    if (error) error.textContent = message;
  }
  if (Object.keys(errors).length) {
    fields[Object.keys(errors)[0]].focus();
    return false;
  }
  return true;
}

function showSignupServerError(form, error) {
  const message = error.message || "La création du compte a échoué.";
  const target = /adresse e-mail|e-mail|courriel/i.test(message)
    ? "email"
    : /service/i.test(message)
      ? "serviceId"
      : /mot de passe|password/i.test(message)
        ? "confirmPassword"
        : "";
  const fieldError = target && form.querySelector(`[data-error-for="${target}"]`);
  if (fieldError) fieldError.textContent = message;
  else {
    const formError = form.querySelector(".login-error");
    if (formError) formError.textContent = message;
  }
}

async function handleAuthentication(form, action) {
  const fields = new FormData(form);
  const values = action === "login"
    ? { email: String(fields.get("email")).trim(), password: String(fields.get("password")) }
    : action === "register-user"
      ? {
          name: String(fields.get("name")).trim(),
          email: String(fields.get("email")).trim(),
          password: String(fields.get("password")),
          confirmPassword: String(fields.get("confirmPassword")),
          serviceId: Number(fields.get("serviceId"))
        }
      : { name: String(fields.get("name")).trim(), email: String(fields.get("email")).trim(), password: String(fields.get("password")) };
  if (action === "register-user" && !validateSignupForm(form)) return;
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const payload = await apiRequest(action, { method: "POST", body: values });
    if (action === "register-user") {
      authEmail = values.email;
      authNotice = "Votre compte a été créé. Vous pouvez maintenant vous connecter.";
      authMode = "login";
      forceLoginAfterSignup = true;
      showSignIn = true;
      render();
      app.querySelector("#signin-email")?.focus();
    } else {
      applyBootstrap(payload);
      showSignIn = false;
      activePage = "dashboard";
      render();
    }
  } catch (error) {
    if (action === "register-user") showSignupServerError(form, error);
    else {
      const message = form.querySelector(".login-error");
      if (message) message.textContent = error.message;
    }
    button.disabled = false;
  }
}

function updateOperationForm(form) {
  const type = form.querySelector("#movement-type")?.value;
  const adjustment = type === "Ajustement";
  const reasonField = form.querySelector(".adjustment-reason-field");
  if (reasonField) reasonField.hidden = !adjustment;
  let hasNegativeAdjustment = false;
  for (const line of form.querySelectorAll(".operation-line")) {
    const select = line.querySelector('[name="productId"]');
    const quantity = line.querySelector('[name="quantity"]');
    const decimalsAllowed = select.selectedOptions[0]?.dataset.decimals === "true";
    quantity.step = decimalsAllowed ? "0.001" : "1";
    if (adjustment) quantity.removeAttribute("min");
    else quantity.min = decimalsAllowed ? "0.001" : "1";
    quantity.placeholder = adjustment ? "Ex. -2 ou 5" : "Ex. 3";
    if (adjustment && Number(quantity.value) < 0) hasNegativeAdjustment = true;
  }
  const reason = form.querySelector('[name="reason"]');
  if (reason) reason.required = hasNegativeAdjustment;
}

function updateProductQuantitySteps(form) {
  if (!form) return;
  const unit = form.querySelector("#product-unit")?.selectedOptions[0];
  const step = unit?.dataset.decimals === "true" ? "0.001" : "1";
  form.querySelector("#product-quantity").step = step;
  form.querySelector("#product-minimum").step = step;
}

function updateUserServiceRequirement(form) {
  if (!form) return;
  const isRegularUser = form.querySelector("#user-role").value === "UTILISATEUR";
  form.querySelector("#user-service").required = isRegularUser;
}

async function logoutToEntry() {
  const logoutButtons = [...app.querySelectorAll('[data-action="logout"]')];
  logoutButtons.forEach((item) => { item.disabled = true; });
  try {
    await apiRequest("logout", { method: "POST" });
  } catch (error) {
    logoutButtons.forEach((item) => { item.disabled = false; });
    showToast(error.message);
    return;
  }

  currentUser = null;
  data = { products: [], movements: [], users: [], categories: [], units: [], services: [] };
  showSignIn = false;
  forceLoginAfterSignup = false;
  activePage = "dashboard";
  modalOpen = false;
  menuOpen = false;
  try {
    await refreshBootstrap();
    showToast("Session fermée. Vos comptes et données sont conservés.");
  } catch (error) {
    appError = error.message;
    appReady = true;
    render();
  }
}

function exportMovements() {
  const rows = [["N° opération", "Type", "Référence", "Produit", "Quantité", "Avant", "Après", "Service", "Utilisateur", "Observation", "État", "Date et heure"]];
  for (const movement of data.movements) {
    const product = data.products.find((item) => item.id === movement.productId);
    rows.push([
      movement.id,
      movement.type,
      movement.productCode || product?.code || "",
      movement.productName || product?.name || "",
      movement.quantity,
      movement.before,
      movement.after,
      movement.service,
      movement.user,
      movement.reason || "",
      movement.cancelledAt ? "Annulée" : "",
      formatDateTime(movement.date)
    ]);
  }
  const csv = "\uFEFF" + rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = `realstak-mouvements-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

app.addEventListener("click", (event) => {
  const pageTarget = event.target.closest("[data-page]");
  if (pageTarget) {
    activePage = pageTarget.dataset.page;
    menuOpen = false;
    render();
    return;
  }
  const artTarget = event.target.closest("[data-art-action]");
  if (artTarget) {
    const action = artTarget.dataset.artAction;
    if (action === "previous-seed") setArtSeed(Math.max(1, artSeed - 1));
    if (action === "next-seed") setArtSeed(Math.min(2147483647, artSeed + 1));
    if (action === "random-seed") setArtSeed(Math.floor(Math.random() * 2147483647) + 1);
    if (action === "go-seed") setArtSeed(document.querySelector("#art-seed-input").value);
    if (action === "regenerate") initializeArtwork();
    if (action === "set-color") {
      const color = artTarget.dataset.color;
      if (!/^#[0-9a-f]{6}$/i.test(color)) return;
      artParams.color = color;
      const picker = document.querySelector("#art-color");
      if (picker) picker.value = color;
      app.querySelectorAll('[data-art-action="set-color"]').forEach((button) => {
        const selected = button.dataset.color.toLowerCase() === color.toLowerCase();
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }
    if (action === "toggle-direction") {
      artParams.direction *= -1;
      const directionButton = document.querySelector('[data-art-action="toggle-direction"]');
      const directionLabel = document.querySelector("#art-direction-label");
      if (directionButton) directionButton.setAttribute("aria-pressed", String(artParams.direction < 0));
      if (directionLabel) directionLabel.textContent = artParams.direction > 0 ? "Horaire" : "Antihoraire";
    }
    if (action === "reset") {
      artSeed = 1407;
      artParams = { ...DEFAULT_ART_PARAMS };
      render();
      initializeArtwork();
    }
    if (action === "download") {
      if (artInstance) artInstance.saveCanvas(`realstak-flux-${artSeed}`, "png");
      else showToast("La visualisation n’est pas encore prête.");
    }
    return;
  }
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  if (action === "logout") {
    logoutToEntry();
  } else if (action === "new-product") {
    if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
    modalOpen = "product";
    render();
  } else if (action === "new-movement") {
    modalOpen = "movement";
    render();
  } else if (action === "product-movement") {
    modalOpen = { productId: target.dataset.id };
    render();
  } else if (action === "new-user") {
    if (currentUser.role !== "Administratrice") return showToast("Accès réservé à l’administratrice.");
    modalOpen = "user";
    render();
  } else if (action === "toggle-unit-form") {
    const panel = app.querySelector("#unit-create-panel");
    panel.hidden = !panel.hidden;
  } else if (action === "toggle-service-form") {
    const panel = app.querySelector("#service-management-panel");
    panel.hidden = !panel.hidden;
  } else if (action === "create-service") {
    handleServiceCreate();
  } else if (action === "archive-service") {
    handleServiceArchive(target.dataset.id);
  } else if (action === "archive-product") {
    handleProductArchive(target.dataset.id);
  } else if (action === "cancel-operation") {
    handleOperationCancel(target.dataset.id);
  } else if (action === "add-operation-line") {
    const form = app.querySelector("#movement-form");
    const lines = form?.querySelector("#operation-lines");
    if (lines && lines.children.length < 100) {
      lines.insertAdjacentHTML("beforeend", renderOperationLine(data.products, data.units));
      updateOperationForm(form);
    } else {
      showToast("Une opération ne peut pas dépasser 100 lignes.");
    }
  } else if (action === "remove-operation-line") {
    const form = app.querySelector("#movement-form");
    const line = target.closest(".operation-line");
    if (form?.querySelectorAll(".operation-line").length > 1) {
      line.remove();
      updateOperationForm(form);
    } else {
      showToast("Une opération doit contenir au moins un produit.");
    }
  } else if (action === "retry") {
    appError = "";
    refreshBootstrap().catch((error) => {
      appError = error.message;
      render();
    });
  } else if (action === "close-modal") {
    modalOpen = false;
    render();
  } else if (action === "backdrop" && event.target === target) {
    modalOpen = false;
    render();
  } else if (action === "toggle-menu") {
    menuOpen = !menuOpen;
    render();
  } else if (action === "export") {
    exportMovements();
    showToast("Export CSV téléchargé.");
  } else if (action === "enter-app") {
    showSignIn = true;
    authMode = "login";
    forceLoginAfterSignup = false;
    render();
  } else if (action === "back-to-entry") {
    showSignIn = false;
    forceLoginAfterSignup = false;
    render();
  } else if (action === "home") {
    if (currentUser) activePage = "dashboard";
    else showSignIn = false;
    modalOpen = false;
    menuOpen = false;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "explore-entry") {
    document.querySelector("#soundscape-section")?.scrollIntoView({ behavior: "smooth" });
  }
});

app.addEventListener("input", (event) => {
  if (event.target.closest("#signup-form")) {
    const fieldError = event.target.form.querySelector(`[data-error-for="${event.target.name}"]`);
    if (fieldError) fieldError.textContent = "";
    event.target.form.querySelector(".login-error").textContent = "";
  } else if (event.target.closest("#movement-form")) {
    updateOperationForm(event.target.closest("#movement-form"));
  } else if (event.target.dataset.search === "products") {
    productSearch = event.target.value;
    const start = event.target.selectionStart;
    render();
    const input = app.querySelector('[data-search="products"]');
    input.focus();
    input.setSelectionRange(start, start);
  } else if (event.target.dataset.search === "movements") {
    movementSearch = event.target.value;
    const start = event.target.selectionStart;
    render();
    const input = app.querySelector('[data-search="movements"]');
    input.focus();
    input.setSelectionRange(start, start);
  } else if (event.target.dataset.artParam) {
    const parameter = event.target.dataset.artParam;
    if (parameter === "color") {
      artParams.color = event.target.value;
      app.querySelectorAll('[data-art-action="set-color"]').forEach((button) => {
        const selected = button.dataset.color.toLowerCase() === artParams.color.toLowerCase();
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      return;
    }
    artParams[parameter] = Number(event.target.value);
    const value = document.querySelector(`#art-${parameter}-value`);
    if (value) value.textContent = parameter === "speed" ? `${artParams.speed.toFixed(1)}×` : String(artParams[parameter]);
  }
});

app.addEventListener("change", (event) => {
  if (event.target.closest("#signup-form")) {
    const fieldError = event.target.form.querySelector(`[data-error-for="${event.target.name}"]`);
    if (fieldError) fieldError.textContent = "";
  }
  if (event.target.dataset.filter === "category") {
    productCategory = event.target.value;
    render();
  }
  if (event.target.dataset.artParam === "particles") initializeArtwork();
  if (event.target.closest("#movement-form")) updateOperationForm(event.target.closest("#movement-form"));
  if (event.target.id === "product-unit") updateProductQuantitySteps(event.target.form);
  if (event.target.id === "user-role") updateUserServiceRequirement(event.target.form);
});

app.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (event.target.id === "signin-form") {
    await handleAuthentication(event.target, "login");
  } else if (event.target.id === "signup-form") {
    await handleAuthentication(event.target, "register-user");
  } else if (event.target.id === "setup-form") {
    await handleAuthentication(event.target, "setup-admin");
  } else if (event.target.id === "product-form") {
    await handleProductSubmit(event.target);
  } else if (event.target.id === "movement-form") {
    await handleMovementSubmit(event.target);
  } else if (event.target.id === "user-form") {
    await handleUserSubmit(event.target);
  }
});

app.addEventListener("click", (event) => {
  const authTarget = event.target.closest('[data-action="show-login"], [data-action="show-signup"]');
  if (authTarget) {
    authEmail = app.querySelector("#signup-email, #signin-email")?.value.trim() || "";
    authNotice = "";
    const previousBox = app.querySelector(".signin-box");
    const previousHeight = previousBox?.getBoundingClientRect().height;
    authMode = authTarget.dataset.action === "show-signup" ? "signup" : "login";
    render();
    const nextBox = app.querySelector(".signin-box");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (nextBox && previousHeight && !reducedMotion) {
      const nextHeight = nextBox.getBoundingClientRect().height;
      nextBox.style.height = `${previousHeight}px`;
      nextBox.style.overflow = "hidden";
      nextBox.style.transition = "height 350ms ease";
      nextBox.getBoundingClientRect();
      nextBox.style.height = `${nextHeight}px`;
      window.setTimeout(() => {
        if (!nextBox.isConnected) return;
        nextBox.style.height = "";
        nextBox.style.overflow = "";
        nextBox.style.transition = "";
      }, 380);
    }
    window.requestAnimationFrame(() => {
      app.querySelector(authMode === "signup" ? "#signup-name" : "#signin-email")?.focus();
    });
    return;
  }
  const target = event.target.closest('[data-action="create-unit"]');
  if (target) handleUnitCreate();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalOpen) {
    modalOpen = false;
    render();
  }
});

async function startApplication() {
  await loadTemplates();
  renderConnectionState(app, appReady, appError);
  try {
    await refreshBootstrap();
  } catch (error) {
    appError = error.message;
    appReady = true;
    render();
  }
}

startApplication().catch((error) => {
  console.error("Realstak° n’a pas pu démarrer.", error);
  app.textContent = error.message;
});
