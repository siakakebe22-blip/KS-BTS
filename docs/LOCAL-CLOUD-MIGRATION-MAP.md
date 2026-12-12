# Cartographie de migration locale vers Firestore — KS BTP

## Objet et limites

Ce document décrit la correspondance entre les données réellement présentes dans `localStorage` (`ks_btp_v1`) et le modèle Firestore cible. Il prépare la future fonction serveur et la migration sans modifier l'application, les règles, Firebase ou les données du navigateur.

**Aucune synchronisation, migration ou écriture cloud n'est activée par ce document.**

## 1. Source locale constatée

La racine locale contient notamment :

- `company` (libellé, actuellement « KS BTP »), `currency`, `threshold` ;
- `materials[]`, `sites[]`, `suppliers[]`, `purchases[]`, `purchaseOrders[]` ;
- `movements[]`, `documents[]`, `maintenance[]` ;
- les éventuelles collections locales complémentaires déjà présentes dans les sauvegardes.

Les matériels possèdent un `id` local, une référence métier, un `quantity` total, des soldes `balances` indexés par emplacement, une unité, un seuil et parfois un CUMP / historique d'achat. Les chantiers ont un `id` local. Les bons et mouvements possèdent leurs propres identifiants, mais certaines anciennes écritures conservent les noms d'emplacements plutôt que leurs identifiants.

## 2. Identité de l'entreprise et du magasin central

- Ne jamais utiliser le libellé `company: "KS BTP"` comme identifiant de sécurité.
- Créer un `companyId` immuable dans une procédure d'initialisation administrée, après vérification du compte propriétaire.
- Réserver un identifiant technique fixe au magasin central, par exemple `central`, dans le périmètre de cette entreprise. Il ne doit jamais être confondu avec un chantier.
- Les identifiants des chantiers doivent être conservés via `legacyId` et associés à un `siteId` cloud stable.
- Chaque opération métier cloud doit porter explicitement `companyId`. Les opérations de chantier portent les identifiants source/destination, pas seulement leurs noms affichés.

La création de l'entreprise et de ses appartenances doit être réalisée par un processus de confiance. Aucun client ne peut s'attribuer un rôle ou une entreprise.

## 3. Correspondance des collections

| Donnée locale | Collection Firestore cible | Correspondance / précaution |
|---|---|---|
| `sites[]` | `companies/{companyId}/sites` | Conserver `id` comme `legacyId`; créer un identifiant cloud stable; conserver nom et statut. |
| `materials[]` | `companies/{companyId}/materials` | Conserver `id`, référence, unité, catégorie, type, seuil et statut; ne pas recalculer silencieusement les soldes. |
| `materials[].balances` | soldes par matériel et emplacement | Convertir chaque clé locale d'emplacement en `siteId` cloud; `central` reste le magasin central. |
| `suppliers[]` | `companies/{companyId}/suppliers` | Conserver l'identifiant local et les coordonnées disponibles. |
| `purchaseOrders[]` | `companies/{companyId}/purchaseOrders` | Préserver lignes, statuts, validations et références historiques. |
| `purchases[]` et historique d'achat | `receipts` / pièces d'achat | Préserver facture, fournisseur, date, quantité, prix, devise, destination et CUMP avant/après. Dédupliquer les objets présents à plusieurs endroits. |
| `documents[]` | `vouchers` | Conserver référence, type, statut, auteur si disponible, bénéficiaire, motif et lien vers mouvements. |
| `movements[]` | `movements` | Import historique uniquement via processus privilégié; préserver les mouvements liés aux bons sans les rejouer comme nouvelles variations de stock. |
| `maintenance[]` | `maintenance` | Conserver matériel, dates, état, coûts et historique disponible. |
| sauvegardes / inventaires | `inventoryCounts` et `migrationRuns` | Préserver les comptages, écarts, fichier source et résultat de contrôle. |

## 4. Règles de transformation obligatoires

1. Attribuer un identifiant de migration et conserver sur chaque document `legacyId`, `migrationRunId` et `sourceSchemaVersion`.
2. Produire une table de correspondance locale/cloud pour les entreprises, chantiers, matériels, fournisseurs, commandes, bons, factures et mouvements.
3. Ne jamais déduire un identifiant depuis un nom affiché. Les noms peuvent changer et ne sont pas uniques.
4. Résoudre les emplacements des mouvements historiques : lorsqu'une écriture ne contient qu'un nom, la migration doit demander une correspondance non ambiguë ou la placer en anomalie à examiner. Ne pas choisir arbitrairement un chantier.
5. Ne pas additionner une deuxième fois les mouvements déjà reflétés dans les soldes importés. Les soldes d'ouverture et l'historique importé doivent être séparés et rapprochés.
6. Vérifier pour chaque matériel : quantité totale locale, somme des soldes par emplacement, valeur et CUMP. Toute différence bloque la validation du lot.
7. Préserver les montants et la devise GNF sans conversion implicite.
8. Les dates locales sans fuseau doivent être interprétées et documentées avant conversion en horodatage serveur.
9. Conserver les références métier existantes; les nouveaux numéros cloud seront générés côté serveur et ne réécriront pas l'historique.
10. Une reprise du même lot doit être idempotente : aucun document ni mouvement ne doit être dupliqué.

## 5. Écarts à résoudre avant d'écrire la fonction de stock

- Les profils actuels sont dans `users/{uid}`, mais le rattachement à une entreprise et les appartenances par chantier ne sont pas encore provisionnés.
- Les enregistrements locaux n'ont pas systématiquement `companyId`, `createdBy`, rôle au moment de l'opération ni clé d'idempotence.
- Les mouvements stockent parfois les libellés d'emplacements. La fonction serveur ne doit accepter que des identifiants d'emplacements validés dans l'entreprise.
- Le magasin central existe localement sous la clé `central`, mais doit être défini explicitement dans le référentiel cloud.
- Les bons et leurs mouvements associés représentent une seule opération économique. Le traitement serveur devra créer l'écriture et son bon dans la même transaction ou référencer une pièce existante sans double débit.
- Les opérations locales directes (ajustement, inventaire, réception, transfert, retour, consommation) doivent être classées et leurs autorisations validées avant toute bascule.

## 6. Ordre sûr des prochaines livraisons

1. Valider ce mapping sur un export JSON de test, sans l'envoyer au cloud.
2. Construire un validateur hors ligne qui contrôle les références croisées, les soldes, les CUMP et les doublons.
3. Définir les documents cloud d'entreprise, membre, matériel et emplacement, puis tester leur provisionnement dans l'émulateur.
4. Implémenter la fonction serveur transactionnelle et ses tests d'autorisation, de stock insuffisant, de transferts atomiques et d'idempotence.
5. Préparer un import d'essai isolé et un rapport de rapprochement.
6. Ne proposer la bascule qu'après sauvegarde restaurable, tests multi-comptes et autorisation explicite.

## Condition de sécurité

Tant que ces étapes ne sont pas validées, le stockage `ks_btp_v1` reste la source active. Ne pas déployer de nouvelles règles, de fonction Firebase, ni modifier le parcours de connexion ou les données locales dans le cadre de cette préparation.
