import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { loadTemplates } from "../../frontend/js/ui/template-renderer.mjs";
import {
  renderAuthenticatedPage,
  renderEntryPage,
  renderSignInPage
} from "../../frontend/js/ui/views.mjs";

test("renders each application view from external templates", async () => {
  const originalFetch = globalThis.fetch;
  const originalDOMParser = globalThis.DOMParser;
  const templatePath = new URL("../../frontend/templates/app.html", import.meta.url);
  const source = await readFile(templatePath, "utf8");
  globalThis.fetch = async () => new Response(source, { status: 200 });
  globalThis.DOMParser = class {
    parseFromString(html) {
      return {
        querySelectorAll() {
          return [...html.matchAll(/<template data-template="([^"]+)">([\s\S]*?)<\/template>/g)]
            .map(([, name, innerHTML]) => ({ dataset: { template: name }, innerHTML }));
        }
      };
    }
  };

  try {
    await loadTemplates();
    assert.match(renderEntryPage({ productCount: 2, lowStockCount: 1 }), /2 références suivies/);
    assert.match(renderSignInPage(false), /id="signin-form"/);
    assert.match(renderSignInPage(false), /class="auth-actions"><button class="primary-button" type="submit">Se connecter<\/button><button class="secondary-button" type="button" data-action="show-signup">Créer un compte/);
    assert.match(renderSignInPage(false, "", "signup", [{ id: "service-1", name: "Réserve" }]), /id="signup-form"/);
    assert.match(renderSignInPage(false, "", "signup", [{ id: "service-1", name: "Réserve" }]), /Réserve/);
    assert.match(renderSignInPage(false, "", "signup", [{ id: "service-1", name: "Réserve" }]), /name="confirmPassword"/);
    assert.match(renderSignInPage(false, "", "signup", [], { email: "alice@example.test" }), /value="alice@example\.test"/);
    assert.match(renderSignInPage(false, "", "login", [], { notice: "Compte créé" }), /role="status">Compte créé/);
    assert.match(renderSignInPage(true), /id="setup-form"/);
    assert.match(renderSignInPage(true), /data-action="show-signup">Créer un compte/);

    const currentUser = {
      id: "user-1",
      initials: "AB",
      name: "Alice Bernard",
      role: "Administratrice",
      email: "alice@example.test",
      service: "Réserve"
    };
    const state = {
      data: {
        products: [{ id: "p1", name: "<Produit>", code: "PR-1", category: "Liquides", unit: "L", quantity: 3, minimum: 1, location: "A1", createdAt: "2026-11-30T12:00:00Z" }],
        movements: [{ id: "op-1", line: 1, productId: "p1", type: "Entrée", quantity: 3, service: "Réserve", user: "Alice", date: "2026-11-30T12:00:00Z", reason: "Réassort", cancelledAt: null, cancellationId: null, cancelsOperationId: null }],
        users: [currentUser],
        categories: [{ name: "Liquides" }],
        units: [{ id: "unit-1", name: "L", allowsDecimals: true }],
        services: [{ id: "service-1", name: "Réserve" }]
      },
      currentUser,
      menuOpen: false,
      modalOpen: false,
      artSeed: 1407,
      artParams: { particles: 220, speed: 1, scale: 100, color: "#18765a", direction: 1 },
      productSearch: "",
      productCategory: "Toutes les catégories",
      movementSearch: ""
    };

    for (const page of ["dashboard", "products", "movements", "users", "profile", "visualization"]) {
      const markup = renderAuthenticatedPage(page, state);
      assert.match(markup, /class="app-shell"/);
      assert.ok(markup.length > 100, `${page} should render its page content`);
    }
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "product" }), /id="product-form"/);
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "user" }), /id="user-form"/);
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "movement" }), /id="movement-form"/);
    assert.match(renderAuthenticatedPage("products", state), /&lt;Produit&gt;/);
    assert.match(renderAuthenticatedPage("products", state), /Créé le/);
    assert.match(renderAuthenticatedPage("movements", state), /Observation/);
    assert.match(renderAuthenticatedPage("movements", state), /Annuler/);
    const productMarkup = renderAuthenticatedPage("products", state);
    const productRows = productMarkup.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    assert.match(productRows, /<tr><td><div class="product-cell">/);
    assert.equal((productRows.match(/<td\b/g) ?? []).length, 7);
    const movementMarkup = renderAuthenticatedPage("movements", state);
    const movementRows = movementMarkup.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
    assert.match(movementRows, /<tr><td><span class="code-text">OP-1<\/span>/);
    assert.equal((movementRows.match(/<td\b/g) ?? []).length, 9);
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "product" }), /Autoriser les quantités décimales/);
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "movement" }), /Ajouter ou gérer les services/);
    assert.match(renderAuthenticatedPage("products", { ...state, modalOpen: "movement" }), /data-action="archive-service"/);
    const cancelledState = {
      ...state,
      data: {
        ...state.data,
        movements: state.data.movements.map((movement) => ({ ...movement, cancelledAt: "2026-12-01T10:00:00Z", cancellationId: "op-2" }))
      }
    };
    const cancelledMarkup = renderAuthenticatedPage("movements", cancelledState);
    assert.match(cancelledMarkup, /Annulée/);
    assert.match(cancelledMarkup, /Mouvement inverse : OP-2/);
    assert.doesNotMatch(cancelledMarkup, /data-action="cancel-operation"/);
    const userState = {
      ...state,
      currentUser: { ...currentUser, role: "Utilisateur" },
      data: { ...state.data, movements: state.data.movements.map((movement) => ({ ...movement, reason: "" })) }
    };
    assert.doesNotMatch(renderAuthenticatedPage("products", userState), /data-action="archive-product"/);
    assert.doesNotMatch(renderAuthenticatedPage("movements", userState), /data-action="cancel-operation"/);
    assert.doesNotMatch(
      renderAuthenticatedPage("products", { ...userState, modalOpen: "movement" }),
      /data-action="archive-service"/
    );
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.DOMParser = originalDOMParser;
  }
});
