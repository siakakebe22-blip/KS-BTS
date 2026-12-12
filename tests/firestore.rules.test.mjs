import { readFile } from "node:fs/promises";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

const projectId = "demo-ks-btp";
let env;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  env = await initializeTestEnvironment({ projectId, firestore: { rules } });
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "users/admin-1"), {
      displayName: "Administrateur test",
      email: "admin@example.test",
      role: "admin",
      active: true
    });
    await setDoc(doc(db, "users/member-1"), {
      displayName: "Magasinier test",
      email: "magasinier@example.test",
      role: "storekeeper",
      active: true
    });
    await setDoc(doc(db, "companies/ks-btp/members/admin-1"), {
      uid: "admin-1", role: "admin", active: true, siteIds: []
    });
    await setDoc(doc(db, "companies/ks-btp/members/member-1"), {
      uid: "member-1", role: "storekeeper", active: true, siteIds: ["site-a"]
    });
  });
});

after(async () => {
  await env.cleanup();
});

test("un utilisateur connecté peut lire son propre profil", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertSucceeds(getDoc(doc(db, "users/member-1")));
});

test("un utilisateur ne peut pas lire le profil d'un autre membre", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(getDoc(doc(db, "users/admin-1")));
});

test("un administrateur actif peut lire les profils", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertSucceeds(getDoc(doc(db, "users/member-1")));
});

test("un membre non administrateur ne peut pas modifier un profil", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(updateDoc(doc(db, "users/member-1"), { displayName: "Nom modifié" }));
});

test("un administrateur peut créer un profil avec un rôle autorisé", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertSucceeds(setDoc(doc(db, "users/member-2"), {
    displayName: "Chef de chantier",
    email: "chef@example.test",
    role: "site_manager",
    active: true
  }));
});

test("un administrateur ne peut pas créer un profil avec un rôle inconnu", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertFails(setDoc(doc(db, "users/member-3"), {
    displayName: "Compte invalide",
    email: "invalide@example.test",
    role: "superuser",
    active: true
  }));
});

test("les collections métier restent inaccessibles aux comptes connectés", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertFails(getDoc(doc(db, "companies/ks-btp/materials/mat-1")));
  await assertFails(setDoc(doc(db, "companies/ks-btp/materials/mat-1"), {
    companyId: "ks-btp",
    name: "Matériel test"
  }));
});

test("les collections métier restent inaccessibles sans connexion", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "companies/ks-btp/materials/mat-1")));
});

test("un administrateur inactif ne peut pas gérer les profils", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "users/inactive-admin"), {
      displayName: "Admin inactif",
      email: "inactive@example.test",
      role: "admin",
      active: false
    });
  });
  const db = env.authenticatedContext("inactive-admin").firestore();
  await assertFails(setDoc(doc(db, "users/new-member"), {
    displayName: "Nouveau membre",
    email: "new@example.test",
    role: "storekeeper",
    active: true
  }));
});

test("un membre ne peut pas créer un autre profil", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(setDoc(doc(db, "users/new-member"), {
    displayName: "Nouveau membre",
    email: "new@example.test",
    role: "storekeeper",
    active: true
  }));
});

test("un administrateur ne peut pas supprimer son propre profil", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  const { deleteDoc } = await import("firebase/firestore");
  await assertFails(deleteDoc(doc(db, "users/admin-1")));
});

test("un compte non connecté ne peut pas lire un profil", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "users/member-1")));
});


test("un membre actif peut lire sa propre appartenance à l'entreprise", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertSucceeds(getDoc(doc(db, "companies/ks-btp/members/member-1")));
});

test("un membre ne peut pas lire l'affectation d'un collègue", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(getDoc(doc(db, "companies/ks-btp/members/admin-1")));
});

test("un administrateur de l'entreprise peut créer une affectation valide", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertSucceeds(setDoc(doc(db, "companies/ks-btp/members/member-2"), {
    uid: "member-2", role: "site_manager", active: true, siteIds: ["site-a"]
  }));
});

test("un magasinier ne peut pas modifier les affectations des membres", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(updateDoc(doc(db, "companies/ks-btp/members/member-1"), {
    siteIds: ["site-b"]
  }));
});

test("un membre ne peut pas lire les mouvements tant que les règles métier ne sont pas ouvertes", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(getDoc(doc(db, "companies/ks-btp/movements/movement-1")));
});

test("un membre ne peut pas écrire dans les données d'un chantier tant que les règles métier ne sont pas ouvertes", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/sites/site-a"), {
    companyId: "ks-btp", name: "Chantier A"
  }));
});

test("un administrateur d'entreprise ne peut pas créer une affectation avec siteIds invalide", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/members/member-3"), {
    uid: "member-3", role: "site_manager", active: true, siteIds: "site-a"
  }));
});

test("un membre affecté peut consulter son chantier", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "companies/ks-btp/sites/site-a"), {
      companyId: "ks-btp", name: "Chantier A", status: "active"
    });
  });
  const db = env.authenticatedContext("member-1").firestore();
  await assertSucceeds(getDoc(doc(db, "companies/ks-btp/sites/site-a")));
});

test("un membre non affecté ne peut pas consulter un chantier", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "companies/ks-btp/sites/site-b"), {
      companyId: "ks-btp", name: "Chantier B", status: "active"
    });
  });
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(getDoc(doc(db, "companies/ks-btp/sites/site-b")));
});

test("un directeur actif peut consulter le référentiel des chantiers", async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "users/director-1"), {
      displayName: "Directeur test", email: "director@example.test",
      role: "director", active: true
    });
    await setDoc(doc(db, "companies/ks-btp/members/director-1"), {
      uid: "director-1", role: "director", active: true, siteIds: []
    });
    await setDoc(doc(db, "companies/ks-btp/sites/site-b"), {
      companyId: "ks-btp", name: "Chantier B", status: "active"
    });
  });
  const db = env.authenticatedContext("director-1").firestore();
  await assertSucceeds(getDoc(doc(db, "companies/ks-btp/sites/site-b")));
});

test("l'administrateur peut créer un chantier avec des données valides", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertSucceeds(setDoc(doc(db, "companies/ks-btp/sites/site-new"), {
    companyId: "ks-btp", name: "Nouveau chantier", status: "active"
  }));
});

test("un membre non administrateur ne peut pas créer un chantier", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/sites/site-new"), {
    companyId: "ks-btp", name: "Nouveau chantier", status: "active"
  }));
});

test("la suppression d'un chantier est interdite même à l'administrateur", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "companies/ks-btp/sites/site-a"), {
      companyId: "ks-btp", name: "Chantier A", status: "active"
    });
  });
  const db = env.authenticatedContext("admin-1").firestore();
  const { deleteDoc } = await import("firebase/firestore");
  await assertFails(deleteDoc(doc(db, "companies/ks-btp/sites/site-a")));
});

test("même un administrateur ne peut pas écrire directement un mouvement de stock", async () => {
  const db = env.authenticatedContext("admin-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/movements/movement-admin"), {
    companyId: "ks-btp", siteId: "site-a", type: "consommation", quantity: 1
  }));
});

test("un magasinier ne peut pas écrire directement un mouvement dans Firestore", async () => {
  const db = env.authenticatedContext("member-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/movements/movement-storekeeper"), {
    companyId: "ks-btp", siteId: "site-a", type: "transfert_sortant", quantity: 1
  }));
});

test("un chef de chantier affecté ne peut pas écrire directement un mouvement dans Firestore", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "companies/ks-btp/members/site-manager-1"), {
      uid: "site-manager-1", role: "site_manager", active: true, siteIds: ["site-a"]
    });
  });
  const db = env.authenticatedContext("site-manager-1").firestore();
  await assertFails(setDoc(doc(db, "companies/ks-btp/movements/movement-site-manager"), {
    companyId: "ks-btp", siteId: "site-a", type: "consommation", quantity: 1
  }));
});
