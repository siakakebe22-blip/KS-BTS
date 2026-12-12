# KS-BTS
Application indépendante de gestion des matériels et équipements de chantier. KS BTP permet de suivre les stocks du magasin central aux différents chantiers, gérer les entrées et sorties, les transferts, les réceptions, les retours, les consommations, les réparations et les maintenances. 

## Architecture cloud et migration

Le schéma cible Firestore, les rôles, les règles de sécurité attendues et la procédure de migration sans perte sont décrits dans [docs/FIRESTORE-CLOUD-ARCHITECTURE.md](docs/FIRESTORE-CLOUD-ARCHITECTURE.md). La synchronisation métier reste désactivée tant que les règles et les tests multi-comptes ne sont pas validés.
