import test from "node:test";
import assert from "node:assert/strict";

import { escapeHtml, initials, rolePermissions } from "../../frontend/js/ui/presentation.mjs";

test("escapes HTML-sensitive characters before rendering user-provided values", () => {
  assert.equal(escapeHtml(`<script title="x">&'`), "&lt;script title=&quot;x&quot;&gt;&amp;&#39;");
});

test("creates initials from the first two name parts", () => {
  assert.equal(initials("Élodie Martin Dupont"), "ÉM");
});

test("returns different permissions for administrator and user profiles", () => {
  assert.equal(rolePermissions({ role: "Administratrice" }).length, 4);
  assert.equal(rolePermissions({ role: "Utilisateur" }).length, 2);
});
