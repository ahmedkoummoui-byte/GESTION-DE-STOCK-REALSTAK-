import test from "node:test";
import assert from "node:assert/strict";

import { validateOperationDraft } from "../../frontend/js/domain/operations.mjs";

const validLine = { productId: "1", quantity: "2", signedQuantity: "2" };

test("requires a reason for a negative stock adjustment", () => {
  const negativeAdjustment = [{ ...validLine, quantity: "-1", signedQuantity: "-1" }];
  assert.match(
    validateOperationDraft(negativeAdjustment, "Ajustement", ""),
    /motif est obligatoire/
  );
});

test("rejects a product repeated in the same operation", () => {
  const duplicateLines = [validLine, { ...validLine, quantity: "3" }];
  assert.match(
    validateOperationDraft(duplicateLines, "Entrée", ""),
    /une seule fois/
  );
});

test("accepts a valid multi-product operation", () => {
  const lines = [validLine, { productId: "2", quantity: "0.5", signedQuantity: "0.5" }];
  assert.equal(validateOperationDraft(lines, "Entrée", ""), "");
});
