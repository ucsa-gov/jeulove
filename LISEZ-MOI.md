# Éclipse — Le Secret des Cœurs

Chasse au trésor romantique en duo, version 1.0. Interface française, responsive. Backend Cloudflare Workers + D1 + R2. Les données de démonstration sont modifiables dans l'administration.

## Contenu
- public/ : interface HTML, CSS et JavaScript
- src/worker.js : API et contrôle des accès
- schema.sql : tables et trois énigmes de démonstration
- wrangler.jsonc : configuration Cloudflare

## Installation sur Windows
1. Installer Node.js LTS (version 22 ou supérieure), puis ouvrir un terminal dans ce dossier.
2. Installer Wrangler : `npm install`.
3. Se connecter : `npx wrangler login`.
4. Créer la base : `npx wrangler d1 create eclipse-db`.
5. Copier le database_id affiché dans wrangler.jsonc à la place de REMPLACER_PAR_ID_D1.
6. Créer le stockage : `npx wrangler r2 bucket create eclipse-photos` (activer R2 dans le tableau de bord si nécessaire).
7. Initialiser la base distante : `npx wrangler d1 execute eclipse-db --remote --file=./schema.sql`.
8. Définir le mot de passe admin : `npx wrangler secret put ADMIN_PASSWORD` puis saisir un mot de passe long et unique. Ne pas le mettre dans le code.
9. Déployer : `npx wrangler deploy`.
10. Ouvrir l'adresse workers.dev affichée. Cliquer Administration et saisir le mot de passe.

Les services Cloudflare ont des quotas et peuvent être payants selon l'utilisation. Vérifier les tarifs avant activation, notamment R2.

## Utilisation
- L'administrateur crée et ordonne les énigmes (texte ou photo), définit les réponses, indices et points. Les trois exemples sont à remplacer selon votre parcours.
- Les participants créent une équipe puis transmettent son code à leur partenaire. Chaque navigateur garde son propre accès dans le stockage local. Deux personnes maximum par équipe. Ne pas partager le code publiquement avant que le duo soit complet.
- Les énigmes sont débloquées dans l'ordre. Une réponse texte exacte (insensible à la casse, aux accents et à la ponctuation finale simple) valide l'étape. Une photo nécessite l'approbation de l'administrateur.
- Actualiser pour voir les changements. L'administration permet de suspendre la chasse, valider/refuser les photos et télécharger les photos approuvées en ZIP.
- Le portfolio d'équipe rassemble les photos approuvées. Le bouton Imprimer / PDF ouvre l'impression du navigateur : choisir « Enregistrer au format PDF ». Le ZIP conserve les fichiers originaux. Les photos ne sont pas publiques : accès par session de membre ou administrateur.
- Formats photo : JPEG, PNG, WebP, 8 Mo maximum par photo. Les photos restent dans R2 jusqu'à suppression manuelle dans Cloudflare. Demander l'accord des personnes photographiées et définir une durée de conservation.

## Développement local
`npx wrangler d1 execute eclipse-db --local --file=./schema.sql`
Créer un fichier `.dev.vars` contenant `ADMIN_PASSWORD="votre-mot-de-passe-local"` puis `npx wrangler dev`.
Ne jamais publier .dev.vars ou les identifiants. Le stockage local est distinct du stockage distant.

## Avant une mise en ligne publique
Cette version est conçue pour un petit événement privé. Ajouter une protection anti-abus (limitation de débit et des créations de comptes, par exemple Cloudflare WAF/Turnstile), une politique de confidentialité et une procédure de sauvegarde/suppression des données. Le mot de passe admin et les jetons de session sont des secrets : utiliser HTTPS, ne pas les partager. La perte du stockage local entraîne la perte de l'accès au compte membre ; il n'y a pas de récupération automatique. Ne pas modifier une énigme déjà jouée sans vérifier l'impact sur les scores. La base et le bucket ne sont pas créés automatiquement par le déploiement.
