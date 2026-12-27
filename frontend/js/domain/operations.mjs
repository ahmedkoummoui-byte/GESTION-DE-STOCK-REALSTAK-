export function validateOperationDraft(lines, type, reason) {
  if (!lines.length || lines.some((line) => !line.productId || !line.quantity || Number(line.quantity) === 0)) {
    return "Sélectionnez un produit et une quantité différente de zéro pour chaque ligne.";
  }
  if (new Set(lines.map((line) => line.productId)).size !== lines.length) {
    return "Un produit ne peut apparaître qu’une seule fois dans une opération.";
  }
  const hasNegativeAdjustment = type === "Ajustement" && lines.some((line) => Number(line.signedQuantity) < 0);
  if (hasNegativeAdjustment && !reason.trim()) {
    return "Un motif est obligatoire pour un ajustement négatif.";
  }
  return "";
}
