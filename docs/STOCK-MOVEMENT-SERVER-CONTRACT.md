# Contrat serveur — mouvements de stock KS BTP

## État
Les mouvements de stock restent volontairement inaccessibles depuis le client Firestore. L'application actuelle enregistre les opérations métier dans `localStorage` sous `ks_btp_v1`. Elle ne porte pas encore systématiquement les identifiants `companyId`, `siteId`, l'identité authentifiée de l'auteur, ni une clé d'idempotence sur chaque mouvement. Il serait dangereux d'ouvrir les écritures Firestore directement depuis cette interface.

## Règle de sécurité
- Aucun rôle client, y compris l'administrateur, ne crée, modifie ou supprime directement un document `movements`.
- Les mouvements validés sont immuables.
- Les corrections sont des écritures compensatrices, jamais des modifications silencieuses.
- Les documents de mouvement et les soldes ne doivent être écrits que par une fonction serveur de confiance utilisant le SDK Admin, après vérification explicite des droits.

## Contrat de la future fonction serveur
Une fonction de commande de stock devra recevoir une demande structurée avec :
- `companyId`, `materialId`, type d'opération ;
- quantité strictement positive et unité ;
- `sourceSiteId` et/ou `destinationSiteId` selon l'opération (le magasin central doit avoir un identifiant stable dédié) ;
- motif obligatoire pour consommation, ajustement et correction ;
- `idempotencyKey` unique générée côté client ;
- référence au bon ou à la pièce justificative lorsqu'elle existe.

La fonction devra, dans une transaction atomique :
1. authentifier l'appelant et relire son appartenance active à l'entreprise ;
2. vérifier le rôle et l'affectation à chaque chantier source et destination ;
3. vérifier que le matériel et les emplacements appartiennent à la même entreprise ;
4. relire les soldes courants et refuser toute sortie supérieure au disponible ;
5. appliquer les débits/crédits de transfert sans changer le stock total ;
6. réduire définitivement le stock uniquement pour une consommation autorisée ;
7. enregistrer le mouvement immuable avec auteur, rôle, date serveur, soldes avant/après, motif, référence et clé d'idempotence ;
8. refuser un doublon d'idempotence et retourner le résultat de l'opération déjà enregistrée ;
9. inscrire un événement d'audit dans la même transaction lorsque le modèle le permet.

## Matrice minimale des autorisations
- Administrateur : opérations de gestion, selon politique d'approbation ; jamais d'écriture client directe.
- Directeur : consultation et approbations explicitement déléguées ; pas de mouvement client direct.
- Responsable financier : consultation financière et opérations autorisées par workflow ; pas de mouvement physique client direct.
- Magasinier : réception, sortie/transfert et inventaire dans les emplacements qui lui sont attribués, via fonction serveur.
- Chef de chantier : demandes et consommations sur les chantiers affectés, selon workflow, via fonction serveur.

## Tests requis avant ouverture
- refus de toute écriture directe dans `movements` pour tous les rôles ;
- utilisateur inactif, membre d'une autre entreprise ou non affecté : refus ;
- stock insuffisant : refus sans modification partielle ;
- transfert : débit source et crédit destination atomiques ;
- consommation : débit définitif et motif obligatoire ;
- répétition d'une même clé : aucune double opération ;
- mouvement historique : modification et suppression refusées ;
- panne ou conflit transactionnel : aucun solde partiellement mis à jour.

## Condition d'activation
Ne pas ouvrir les écritures Firestore tant que la fonction serveur, les règles, les tests transactionnels et le parcours de migration n'ont pas été livrés et validés. Le stockage local actuel et les données d'essai doivent rester intacts jusque-là.
