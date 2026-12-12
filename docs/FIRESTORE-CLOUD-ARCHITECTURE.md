# Architecture cloud Firestore — KS BTP

## Objectif et état

Préparer le passage du stockage navigateur (`localStorage`, clé `ks_btp_v1`) à une base Firestore partagée, sans activer de synchronisation ni modifier les données existantes à ce stade.

**État actuel confirmé :**
- Firebase Authentication gère les connexions.
- Les profils sont dans la collection racine `users/{uid}`.
- Les données métier restent dans le navigateur.
- Les règles Firestore refusent les lectures et écritures métier par défaut.
- Aucun import automatique ne doit être exécuté avant sauvegarde, validation du périmètre et essai de migration.

## 1. Structure cible

Toutes les données métier sont isolées par entreprise. Le modèle autorise plusieurs entreprises ultérieurement, sans mélanger KS BTP avec les autres projets KS.

```text
users/{uid}
companies/{companyId}
  members/{uid}
  sites/{siteId}
  materials/{materialId}
  suppliers/{supplierId}
  purchaseOrders/{orderId}
  receipts/{receiptId}
  invoices/{invoiceId}
  payments/{paymentId}
  movements/{movementId}
  vouchers/{voucherId}
  maintenance/{maintenanceId}
  inventoryCounts/{countId}
  auditLogs/{eventId}
  counters/{counterId}
  migrationRuns/{runId}
```

Chaque document métier porte `companyId`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy` lorsque ces champs s'appliquent. Les opérations liées à un chantier portent aussi `siteId` ou un couple source/destination. Les références métier (`MAT-…`, `CMD-…`, `BON-…`) sont attribuées par transaction serveur, jamais par un compteur local.

## 2. Profil et appartenance

Le profil `users/{uid}` demeure la référence de connexion et contient au minimum :
- `displayName`, `email`, `role`, `active`
- `companyIds` : entreprises auxquelles le compte appartient.

Le document `companies/{companyId}/members/{uid}` est la source d'autorisation métier :
- `uid`, `role`, `active`
- `siteIds` : chantiers auxquels le membre est affecté (liste vide réservée aux rôles ayant une portée globale).
- `permissionsVersion`, `createdAt`, `updatedAt`.

Ne jamais faire confiance à un rôle ou à un `siteId` fourni uniquement par le navigateur. Les règles doivent relire le document membre correspondant à l'utilisateur authentifié.

## 3. Rôles et portée

| Opération | Administrateur | Directeur | Responsable financier | Magasinier | Chef de chantier |
|---|---:|---:|---:|---:|---:|
| Gérer les membres | Oui | Non | Non | Non | Non |
| Consulter le tableau de bord global | Oui | Oui | Selon finances | Selon stock | Chantiers affectés |
| Créer / soumettre une commande | Oui | Selon délégation | Oui | Non | Demande seulement |
| Approuver / refuser une commande | Oui | Oui | Non | Non | Non |
| Enregistrer une réception physique | Oui | Consultation | Non | Oui | Selon affectation |
| Vérifier une facture | Oui | Consultation | Oui | Non | Non |
| Autoriser le paiement | Oui | Oui | Non | Non | Non |
| Enregistrer un règlement autorisé | Oui | Selon délégation | Oui | Non | Non |
| Mouvements et inventaires | Oui | Consultation | Consultation | Oui | Sur chantiers affectés |
| Modifier paramètres société | Oui | Selon délégation | Non | Non | Non |

Ces règles sont le contrat fonctionnel initial ; les délégations devront être configurables et validées avant activation. Les règles Firestore et, pour les opérations critiques, des fonctions serveur doivent faire respecter les autorisations.

## 4. Modèle métier

### Matériels
Désignation, référence, catégorie, type consommable/réutilisable, unité, seuil, statut, CUMP et quantités par emplacement. Les quantités globales sont dérivées des soldes d'emplacements, pas modifiées directement par un formulaire.

### Chantiers
Nom, adresse, responsable, statut, membres affectés. Un chantier clôturé reste consultable pour préserver l'historique.

### Mouvements et bons
Un mouvement est une écriture historique non supprimable. Champs : matériel, quantité, type, date, auteur, emplacement source/destination, soldes avant/après, motif, référence de document et clé d'idempotence. Une correction est une nouvelle écriture compensatrice, jamais une réécriture silencieuse.

### Achats
Commande, lignes, approbations, réceptions partielles, facture, vérification, approbation de paiement et paiements. La réception validée met à jour le stock et le CUMP dans une transaction atomique. Les factures et paiements restent distincts des réceptions physiques.

### Audit
Journal append-only : acteur authentifié, rôle au moment de l'action, opération, entité, identifiant, date serveur, motif et références avant/après utiles. Les clients ne peuvent pas modifier ou effacer ce journal.

## 5. Principes de sécurité Firestore

1. Refuser par défaut tout accès non explicitement autorisé.
2. Vérifier `request.auth.uid`, l'appartenance active à l'entreprise et le rôle depuis Firestore.
3. Vérifier l'affectation au chantier pour les opérations locales.
4. Réserver les approbations sensibles et les changements de soldes à des transactions contrôlées.
5. Empêcher la suppression des mouvements, bons, réceptions, factures et paiements validés.
6. Ne jamais stocker de mot de passe dans Firestore.
7. Ne pas ouvrir une règle globale `allow read, write: if request.auth != null`.

## 6. Migration locale vers le cloud

La migration sera réalisée en mode progressif et vérifiable :

1. Export JSON local avec date, taille, version de schéma et empreinte du fichier.
2. Validation du fichier : matériels, chantiers, fournisseurs, commandes, mouvements, bons, factures, paiements et références croisées.
3. Création d'un lot de migration avec identifiant stable.
4. Import dans un espace de test isolé, par lots et avec identifiants déterministes.
5. Contrôle des quantités par emplacement, soldes globaux, CUMP, totaux fournisseurs et rapprochements.
6. Test avec plusieurs comptes et plusieurs appareils.
7. Comparaison local/cloud et procès-verbal des écarts.
8. Bascule seulement après accord explicite ; conserver l'export d'origine en sauvegarde.

Chaque document importé doit garder `legacyId`, `migrationRunId` et `sourceSchemaVersion`. Une reprise du même lot ne doit jamais créer de doublons.

## 7. Mode hors connexion

Le navigateur conserve temporairement les opérations non synchronisées dans une file locale. Chaque opération reçoit un UUID, un auteur, un horodatage local et une clé d'idempotence. À la reconnexion, le serveur valide droits, stock disponible et ordre des opérations. Les conflits de stock sont mis en attente pour résolution ; aucune synchronisation ne doit écraser silencieusement un solde plus récent.

## 8. Conditions avant activation

- Règles Firestore testées avec Emulator Suite (accès autorisé et refusé pour chaque rôle).
- Transactions et doublons testés.
- Sauvegarde restaurable vérifiée.
- Tests multi-comptes et multi-appareils réalisés.
- Procédure de retour au stockage local documentée.
- Autorisation explicite de l'utilisateur avant migration ou bascule.

**Important :** ce document décrit l'architecture cible. Il n'active pas la synchronisation cloud, ne migre aucune donnée et ne modifie pas les règles d'accès actuellement fermées.
