import test from "node:test";
import assert from "node:assert/strict";
import { validateLocalExport } from "../scripts/validate-local-export.mjs";

const valid = () => ({
  materials: [{ id: "m1", ref: "MAT-0001", quantity: 8, balances: { central: 5, s1: 3 }, cump: 12 }],
  sites: [{ id: "s1", name: "Chantier A" }],
  suppliers: [{ id: "f1", name: "Fournisseur A" }],
  movements: [{ id: "mv1", materialId: "m1", quantity: 2, location: "Chantier A" }],
  documents: [{ id: "b1", materialId: "m1", quantity: 2 }],
  purchases: [],
  purchaseOrders: [],
  maintenance: []
});

test("valide une sauvegarde cohérente sans modifier les données", () => {
  const data = valid();
  const before = structuredClone(data);
  const result = validateLocalExport(data);
  assert.equal(result.valid, true);
  assert.equal(result.summary.totalQuantity, 8);
  assert.deepEqual(data, before);
});

test("refuse un stock total différent de la somme des emplacements", () => {
  const data = valid();
  data.materials[0].quantity = 9;
  const result = validateLocalExport(data);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /ne correspond pas aux soldes/);
});

test("refuse un solde négatif et un emplacement inconnu", () => {
  const data = valid();
  data.materials[0].balances = { central: -1, chantier-inconnu: 9 };
  data.materials[0].quantity = 8;
  const result = validateLocalExport(data);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /solde invalide/);
  assert.match(result.errors.join(" "), /emplacement inconnu/);
});

test("refuse les références de matériel orphelines", () => {
  const data = valid();
  data.movements[0].materialId = "missing";
  const result = validateLocalExport(data);
  assert.equal(result.valid, false);
  assert.match(result.errors.join(" "), /matériel absent/);
});

test("signale les emplacements historiques conservés comme libellés", () => {
  const result = validateLocalExport(valid());
  assert.ok(result.warnings.some(x => x.includes("libellé")));
});

test("refuse une racine JSON qui n'est pas un objet", () => {
  assert.equal(validateLocalExport([]).valid, false);
});
