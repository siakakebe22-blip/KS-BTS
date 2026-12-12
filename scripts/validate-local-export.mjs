import fs from "node:fs";

const COLLECTIONS = ["materials", "sites", "suppliers", "purchases", "purchaseOrders", "movements", "documents", "maintenance"];

export function validateLocalExport(data) {
  const errors = [];
  const warnings = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, errors: ["La racine doit être un objet JSON."], warnings, summary: {} };
  }

  const rows = {};
  for (const name of COLLECTIONS) {
    const value = data[name] ?? [];
    if (!Array.isArray(value)) errors.push(name + " doit être un tableau.");
    rows[name] = Array.isArray(value) ? value : [];
  }

  const index = (name, list, key = "id") => {
    const map = new Map();
    for (const [i, item] of list.entries()) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        errors.push(`${name}[${i}] doit être un objet.`);
        continue;
      }
      const value = item[key];
      if (typeof value !== "string" || !value.trim()) {
        errors.push(`${name}[${i}] : identifiant ${key} manquant.`);
      } else if (map.has(value)) {
        errors.push(`${name} : identifiant ${key} dupliqué « ${value} ».`);
      } else map.set(value, item);
    }
    return map;
  };

  const sites = index("sites", rows.sites);
  const materials = index("materials", rows.materials);
  const suppliers = index("suppliers", rows.suppliers);
  index("documents", rows.documents);
  index("movements", rows.movements);

  const refs = new Set();
  for (const m of rows.materials) {
    if (!m || typeof m !== "object") continue;
    if (typeof m.ref === "string" && m.ref.trim()) {
      if (refs.has(m.ref)) errors.push(`Référence matériel dupliquée « ${m.ref} ».`);
      refs.add(m.ref);
    }
    const balances = m.balances ?? { central: Number(m.quantity) || 0 };
    if (!balances || typeof balances !== "object" || Array.isArray(balances)) {
      errors.push(`Matériel ${m.id ?? "sans id"} : balances doit être un objet.`);
      continue;
    }
    let total = 0;
    for (const [locationId, raw] of Object.entries(balances)) {
      const quantity = Number(raw);
      if (!Number.isFinite(quantity) || quantity < 0) {
        errors.push(`Matériel ${m.id ?? "sans id"} : solde invalide pour « ${locationId} ».`);
        continue;
      }
      total += quantity;
      if (locationId !== "central" && !sites.has(locationId)) {
        errors.push(`Matériel ${m.id ?? "sans id"} : emplacement inconnu « ${locationId} ».`);
      }
    }
    if (m.quantity !== undefined) {
      const declared = Number(m.quantity);
      if (!Number.isFinite(declared) || Math.abs(declared - total) > 0.000001) {
        errors.push(`Matériel ${m.id ?? "sans id"} : quantity (${m.quantity}) ne correspond pas aux soldes (${total}).`);
      }
    }
    const cump = m.cump ?? m.averageCost;
    if (cump !== undefined && (!Number.isFinite(Number(cump)) || Number(cump) < 0)) {
      errors.push(`Matériel ${m.id ?? "sans id"} : CUMP invalide.`);
    }
  }

  for (const collection of ["movements", "documents", "purchases", "maintenance"]) {
    for (const item of rows[collection]) {
      if (!item || typeof item !== "object") continue;
      if (item.materialId && !materials.has(item.materialId)) {
        errors.push(`${collection} ${item.id ?? "sans id"} : matériel absent (${item.materialId}).`);
      }
      if (item.supplierId && !suppliers.has(item.supplierId)) {
        warnings.push(`${collection} ${item.id ?? "sans id"} : fournisseur absent (${item.supplierId}).`);
      }
      if (item.siteId && !sites.has(item.siteId)) {
        errors.push(`${collection} ${item.id ?? "sans id"} : chantier absent (${item.siteId}).`);
      }
      if (item.quantity !== undefined && (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0)) {
        errors.push(`${collection} ${item.id ?? "sans id"} : quantité non positive ou invalide.`);
      }
      if ((item.source || item.destination || item.location) && !item.sourceSiteId && !item.destinationSiteId && !item.siteId) {
        warnings.push(`${collection} ${item.id ?? "sans id"} : emplacement stocké sous forme de libellé; correspondance manuelle à vérifier avant migration.`);
      }
    }
  }

  for (const order of rows.purchaseOrders) {
    if (order?.materialId && !materials.has(order.materialId)) {
      errors.push(`Commande ${order.id ?? "sans id"} : matériel absent (${order.materialId}).`);
    }
    if (order?.supplierId && !suppliers.has(order.supplierId)) {
      warnings.push(`Commande ${order.id ?? "sans id"} : fournisseur absent (${order.supplierId}).`);
    }
  }

  const totalQuantity = rows.materials.reduce((sum, m) => sum + (Number(m?.quantity) || 0), 0);
  return {
    valid: errors.length === 0,
    errors,
    warnings: [...new Set(warnings)],
    summary: {
      materials: rows.materials.length,
      sites: rows.sites.length,
      suppliers: rows.suppliers.length,
      movements: rows.movements.length,
      documents: rows.documents.length,
      totalQuantity
    }
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage : node scripts/validate-local-export.mjs <sauvegarde.json>");
    process.exitCode = 2;
  } else {
    try {
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      const result = validateLocalExport(data);
      console.log(JSON.stringify(result, null, 2));
      if (!result.valid) process.exitCode = 1;
    } catch (error) {
      console.error("Lecture ou analyse JSON impossible :", error.message);
      process.exitCode = 2;
    }
  }
}
