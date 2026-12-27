import test from "node:test";
import assert from "node:assert/strict";

import { loadTemplates, renderTemplate } from "../../frontend/js/ui/template-renderer.mjs";

test("loads external HTML templates and escapes text placeholders", async () => {
  const originalFetch = globalThis.fetch;
  const originalDOMParser = globalThis.DOMParser;
  const source = '<template data-template="message"><p>{{text}}</p><div>{{{trusted}}}</div></template>';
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
    assert.equal(
      renderTemplate("message", { text: "<script>alert(1)</script>", trusted: "<strong>trusted</strong>" }),
      "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p><div><strong>trusted</strong></div>"
    );
    assert.throws(() => renderTemplate("missing"), /Modèle HTML introuvable/);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.DOMParser = originalDOMParser;
  }
});
