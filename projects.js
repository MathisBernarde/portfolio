/* ==========================================================================
   DONNÉES DES PROJETS
   --------------------------------------------------------------------------
   Champs d'un projet :
     id, name, short (nom court pour la matrice), cat (ext | web | tool | infra), year, wide (carte large)
     status   : { kind: live | wip | private | done, label }
     cover    : { sig, bg, fg, mono? }       visuel typographique de la carte
     pitch    : phrase de la carte
     tagline  : accroche de la fiche
     role     : ce que j'ai fait
     metrics  : [{ n, l }]                   chiffres clés
     need     : le besoin / le problème
     delivered: ce que j'ai livré
     value    : [..]                         ce que ça apporte
     tech     : [{ t, items: [..] }]         détails techniques, par domaine
     stack    : [..]
     links    : [{ label, url }]
     video    : { src, poster } ou { embed } (facultatif)
     quote    : { text, who } (facultatif) : recommandation, seulement avec l'accord écrit de la personne citée
   Vidéo : déposer assets/videos/<id>.mp4 (et .jpg pour l'affiche) puis ajouter la ligne video
   au projet (chemins absolus : la fiche s'affiche aussi sous /en/ et /projets/). Les vidéos sont
   tournées par script : tools/video/.
   ========================================================================== */

const GH = 'https://github.com/MathisBernarde/';

const PROJECTS = [
    /* ------------------------------------------------------------------ TO-DO */
    {
        id: 'todo', name: 'To-Do List', short: 'To-Do', cat: 'ext', year: '2026', wide: true,
        status: { kind: 'live', label: 'v2.5.2 · en production' },
        cover: { sig: 'E2EE', bg: '#2430e6', fg: '#eeeee9' },
        pitch: 'Tâches, notes et calendrier dans le navigateur et sur iPhone, synchronisés en temps réel et chiffrés de bout en bout.',
        tagline: 'Un gestionnaire de tâches qui vit dans le navigateur et sur l\'iPhone, synchronisé en temps réel et chiffré de bout en bout : même l\'hébergeur ne peut pas lire les données.',
        role: 'Conception, développement full-stack, sécurité et déploiement, seul',
        metrics: [
            { n: 'AES-256', l: 'chiffrement de bout en bout, sur l\'appareil' },
            { n: '0', l: 'octet lisible par le serveur, même par moi' },
            { n: '~170', l: 'tests automatisés qui bloquent toute régression' },
            { n: '2 en 1', l: 'extension et app iPhone, un seul code' },
        ],
        need: 'Les gestionnaires de tâches du marché imposent un choix : une application simple mais enfermée dans un seul appareil, ou un service synchronisé qui stocke vos données en clair chez un tiers. Je voulais un outil instantané, accessible depuis la barre du navigateur comme depuis le téléphone, sans jamais confier le contenu à un serveur capable de le lire.',
        delivered: 'Une extension Chrome / Edge (Manifest V3) conçue « hors ligne d\'abord », dont l\'interface est recompilée automatiquement en application iPhone installable (PWA). Les appareils se synchronisent à travers une API PHP que j\'héberge et que j\'administre, avec un protocole pensé pour ne jamais perdre une écriture et ne jamais exposer une donnée.',
        value: [
            'Confidentialité réelle : ni l\'hébergeur, ni un attaquant ayant accès à la base ne peuvent lire une seule tâche.',
            'Zéro friction : ajout immédiat, fonctionnement sans réseau, synchronisation en direct dès que la connexion revient.',
            'Une base de code pour deux plateformes : chaque évolution de l\'extension arrive sur iPhone au déploiement suivant.',
            'Fiabilité démontrée : chaque bug et chaque faille relevés en audit sont couverts par un test qui bloque toute régression.',
        ],
        tech: [
            { t: 'Chiffrement & sécurité', items: [
                'PBKDF2-SHA256 (600 000 itérations) dérive 512 bits : une clé d\'authentification, envoyée puis hachée côté serveur, et une clé de chiffrement qui ne quitte jamais l\'appareil.',
                'Enveloppement de clés (DEK / KEK) : changer de mot de passe ne réchiffre rien ; une clé de récupération imprimable permet de retrouver l\'accès.',
                'AES-256-GCM sur chaque tâche, dossier et pièce jointe (envoyée par morceaux de 4 Mo liés à leur rang).',
                'Inscription sur invitation à usage unique, jetons par appareil révocables, tentatives limitées, faux sel stable pour ne pas révéler l\'existence d\'un compte.',
            ] },
            { t: 'Synchronisation', items: [
                'Horloges logiques hybrides (HLC) par champ : la modification la plus récente de chaque champ l\'emporte, même si l\'horloge d\'un appareil recule.',
                'Concurrence optimiste par numéro de révision : une écriture en conflit est refusée, fusionnée sur l\'appareil puis renvoyée. Aucune perte.',
                'Pierres tombales pour propager les suppressions, long polling (25 s) pour un rendu quasi temps réel.',
            ] },
            { t: 'Plateformes', items: [
                'Extension MV3 : service worker, alarmes, notifications, menu contextuel, document offscreen pour le son des alarmes.',
                'PWA iPhone : couche de compatibilité qui remplace les API chrome.* (IndexedDB, messages, alarmes), Service Worker hors ligne, notifications Web Push (VAPID).',
                'Notes verrouillées par Face ID / Windows Hello via WebAuthn et l\'extension PRF ; Markdown assaini par DOMPurify.',
                'Interopérabilité calendrier : import / export iCalendar (.ics) avec Apple Calendrier, Outlook et Google.',
            ] },
            { t: 'Qualité & déploiement', items: [
                '~170 tests Playwright : unitaires (crypto, récurrences, CSV, ICS, synchro), bout en bout et sécurité.',
                'Chaque test démarre un Chromium vierge avec une copie de l\'extension : les vraies données ne sont jamais touchées.',
                'Environnement Docker (PHP 8.3 + MariaDB) aligné sur la production, déploiement scripté sur mon serveur Linux, HTTPS automatique.',
            ] },
        ],
        stack: ['JavaScript', 'Manifest V3', 'Web Crypto', 'WebAuthn', 'Service Worker', 'IndexedDB', 'Web Push', 'PHP 8.3', 'MariaDB', 'Docker', 'Playwright'],
        links: [{ label: 'Code de l\'extension (version publique)', url: GH + 'to-do-list-extention' }],
        video: { src: '/assets/videos/todo-v3.mp4', poster: '/assets/videos/todo-v3.jpg' },
    },

    /* ------------------------------------------------------------------ HPB */
    {
        id: 'hpb', name: 'HPB — Intranet', short: 'HPB', cat: 'web', year: '2026', wide: true,
        status: { kind: 'live', label: 'En production' },
        cover: { sig: 'SITE ⇄ DISCORD', bg: '#ff5b2e', fg: '#0f1013' },
        pitch: 'Intranet de pilotage d\'une organisation (communauté GTA RP), relié en temps réel à son serveur Discord par un bot. PHP sans framework, ~26 000 lignes.',
        tagline: 'L\'outil de pilotage complet d\'une organisation : membres, hiérarchie, stocks, logistique, carte et votes, branché en temps réel sur son serveur Discord.',
        role: 'Cahier des charges, architecture, développement full-stack, bot et déploiement, seul',
        metrics: [
            { n: '48 h', l: 'du cahier des charges à la mise en production' },
            { n: '~26 000', l: 'lignes de code, écrites et livrées seul' },
            { n: '0', l: 'framework : tout le socle est maison' },
            { n: '⇄', l: 'site et Discord synchronisés en temps réel' },
        ],
        need: 'Le groupe gérait toute son activité (recrutement, grades, inventaires, véhicules, relations avec les autres organisations) entre des salons Discord et des tableurs. Résultat : aucune traçabilité, des droits flous, et une hiérarchie Discord déconnectée du reste.',
        delivered: 'Un intranet sur mesure en PHP 8.5 sans framework, entièrement navigable sans rechargement, couplé à un bot Discord en Python. Le site est la source de vérité : il décide, contrôle les droits et rédige les messages ; le bot se contente de les publier et de remonter les interactions, via une API interne protégée par clé. Il n\'a jamais accès à la base.',
        value: [
            'Une seule source de vérité : membres, grades et activité alignés entre le site et Discord, dans les deux sens.',
            'Décisions plus rapides : un mouvement de stock se valide d\'un clic, sur le site ou directement depuis Discord.',
            'Traçabilité complète : chaque action importante est journalisée avec son auteur, et rien n\'est perdu grâce à la corbeille.',
            'Adoption immédiate : connexion avec le compte Discord existant, aucun identifiant de plus à retenir.',
        ],
        tech: [
            { t: 'Architecture', items: [
                'MVC maison (routeur, contrôleurs, modèles, vues) : 131 fichiers PHP, aucune dépendance serveur.',
                'Navigation sans rechargement par fragments HTML, avec séparation du cache entre pages et fragments (Vary).',
                'File d\'événements sortants (outbox) : le site rédige, le bot publie. Découplage total entre les deux.',
                'Migrations SQL versionnées, appliquées une seule fois et dans l\'ordre.',
            ] },
            { t: 'Droits & données', items: [
                '26 permissions combinées à une règle de hiérarchie : on n\'agit que sur un compte placé sous le sien, et on ne donne jamais un grade supérieur au sien.',
                'Carte interactive (Leaflet) filtrée par rôle dès la requête SQL : un élément réservé n\'est jamais envoyé au navigateur d\'un autre rôle.',
                'Votes anonymes par conception : aucune ligne en base ne relie un membre à son choix, et le choix n\'entre jamais dans le journal.',
                'Corbeille avec restauration pendant 7 jours, puis effacement anonymisé qui préserve l\'historique.',
            ] },
            { t: 'Sécurité', items: [
                'CSP stricte sans script ni style en ligne ; affichage côté client par textContent contre les XSS.',
                'CSRF vérifié par le routeur et contrôle des en-têtes Origin / Sec-Fetch-Site sur toute écriture.',
                'Écritures conditionnées à l\'état attendu : un double clic ou deux responsables ne traitent jamais deux fois la même action.',
                'Fichiers stockés hors du web, sous un nom aléatoire, type lu dans le contenu ; PHP 8.5.12 minimum exigé face à la faille PHP2Shell.',
            ] },
            { t: 'Bot & exploitation', items: [
                'Bot Python (discord.py) en service systemd sous un compte dédié, configuration hors dépôt.',
                'Synchronisation bidirectionnelle des grades, boutons de validation et de vote, messages réécrits quand leur état change.',
                'Tests unitaires du bot, tests de schéma en transaction annulée, parcours E2E multi-comptes dans Chrome ; chaque route doit déclarer sa barrière d\'accès, sinon les tests échouent.',
                'Déployé sur PHP-FPM 8.5, isolé des autres sites du serveur, avec sauvegardes nocturnes.',
            ] },
        ],
        stack: ['PHP 8.5', 'MariaDB', 'JavaScript', 'Python', 'discord.py', 'Leaflet', 'PHP-FPM', 'systemd', 'Apache'],
        links: [],
        video: { src: '/assets/videos/hpb-v3.mp4', poster: '/assets/videos/hpb-v3.jpg' },
    },

    /* ------------------------------------------------------------------ SASP */
    {
        id: 'sasp', name: 'SASP — Intranet', short: 'SASP', cat: 'web', year: '2026',
        status: { kind: 'live', label: 'En production' },
        cover: { sig: 'RÔLES + AUDIT', bg: '#0f1013', fg: '#eeeee9' },
        pitch: 'Référentiel interne d\'une organisation (communauté GTA RP) : procédures, formation des nouveaux, droits et journal d\'audit.',
        tagline: 'Le référentiel interne d\'une organisation : procédures, textes de référence et formation des nouveaux, avec un contrôle d\'accès digne d\'un outil d\'entreprise.',
        role: 'Refonte complète, développement full-stack et hébergement, seul',
        metrics: [
            { n: '3 jours', l: 'pour passer d\'un outil local à un intranet en ligne' },
            { n: '352', l: 'fiches de référence centralisées et à jour' },
            { n: '100 %', l: 'des modifications tracées, avec l\'avant / après' },
        ],
        need: 'Les procédures, codes radio et textes de référence étaient dispersés entre un wiki externe et des consignes orales. Les nouveaux arrivants n\'avaient aucun parcours de formation, et les responsables aucune visibilité sur qui avait accès à quoi.',
        delivered: 'J\'ai transformé un ancien outil local, sans comptes, en application web hébergée (PHP + MariaDB) : un référentiel consultable et imprimable, un mode entraînement, un parcours d\'intégration avec parrainage, et une console d\'administration complète (comptes, journal, statistiques, maintenance).',
        value: [
            'Un seul endroit fiable pour toute la documentation, tenu à jour automatiquement à partir de la source officielle.',
            'Une intégration des nouveaux structurée : parrain attitré, suivi d\'entraînement par thème, passage de grade validé.',
            'Un accès maîtrisé : un compte retiré est déconnecté en quelques secondes, sans attendre qu\'il recharge la page.',
            'Une gouvernance claire : chaque modification est tracée avec son état avant et après.',
        ],
        tech: [
            { t: 'Contrôle d\'accès', items: [
                '3 rôles (agent, admin, maintenance) et des fonctions cumulables (nouvel arrivant, parrain), avec circuit de validation.',
                'Compte relu à chaque requête et battement de session toutes les 6 s : révocation, suspension ou changement de rôle appliqués immédiatement.',
                'Verrouillage après 5 échecs pendant 15 minutes, mots de passe provisoires à usage unique.',
                'Vue « en tant que » un compte pour les admins, en lecture seule et consignée au journal.',
            ] },
            { t: 'Données & veille', items: [
                'Veille automatique du wiki source toutes les 6 h (outils Python) : différences article par article, validation humaine avant toute intégration.',
                'Détection des renumérotations : les renvois suivent le nouvel article, et les incohérences restent listées jusqu\'à correction.',
                'Corrections en ligne stockées à part : la source d\'origine n\'est jamais écrasée.',
                'Durées de conservation réglables et nettoyage nocturne : on ne garde que ce qui est utile.',
            ] },
            { t: 'Interface', items: [
                'Formulaires en AJAX qui restent utilisables sans JavaScript (amélioration progressive).',
                'Recherche, favoris, fiches imprimables, entraînement avec statistiques par thème.',
                'Icônes Lucide extraites à la demande : aucune dépendance front superflue.',
            ] },
            { t: 'Exploitation', items: [
                'Script d\'installation rejouable : Apache, HTTPS (Let\'s Encrypt), pare-feu, fail2ban, tâches planifiées.',
                'Mise à jour en une commande, sans toucher aux données ni aux comptes en ligne.',
                'Socle (routeur, sécurité, sessions) issu de ma Base SaaS.',
            ] },
        ],
        stack: ['PHP', 'MariaDB', 'JavaScript', 'AJAX', 'Python', 'Apache', 'Bash', 'Let\'s Encrypt'],
        links: [],
        video: { src: '/assets/videos/sasp.mp4', poster: '/assets/videos/sasp.jpg' },
    },

    /* ------------------------------------------------------------------ BASE SAAS */
    {
        id: 'saas', name: 'Base SaaS', short: 'Base SaaS', cat: 'web', year: '2026',
        status: { kind: 'private', label: 'Socle réutilisé' },
        cover: { sig: 'STARTER SaaS', bg: '#c9ccff', fg: '#0f1013' },
        pitch: 'Mon socle SaaS en PHP sans aucune dépendance, et l\'application de restauration complète construite dessus.',
        tagline: 'Un starter SaaS PHP « zéro dépendance » et une application de restauration complète construite dessus : de la commande en ligne à l\'écran cuisine.',
        role: 'Architecture, développement full-stack et documentation',
        metrics: [
            { n: '6 jours', l: 'pour le socle et une application de restauration complète' },
            { n: '2', l: 'intranets en production propulsés par ce socle' },
            { n: '0', l: 'dépendance : tourne sur n\'importe quel hébergeur' },
        ],
        need: 'Chaque nouveau projet PHP repartait de zéro : routeur, sessions, protection CSRF, comptes, composants d\'interface. Les frameworks lourds, eux, passent mal sur un hébergement mutualisé et imposent leur complexité.',
        delivered: 'Un socle MVC documenté, audité et déployable n\'importe où, puis une application de restauration complète pour l\'éprouver en conditions réelles : vitrine, commande en ligne, back-office, cuisine, réservations et statistiques.',
        value: [
            'Mise sur le marché accélérée : un nouveau projet démarre avec l\'authentification, la sécurité et un design system déjà prêts.',
            'Hébergement à bas coût : aucune dépendance, compatible mutualisé.',
            'Un produit métier complet pour un restaurant : commandes, salle, cuisine et fidélisation au même endroit.',
            'Un socle éprouvé : son cœur fait aujourd\'hui tourner deux intranets en production.',
        ],
        tech: [
            { t: 'Socle', items: [
                'Front controller, routeur, classes de base Controller / Model, accès base en singleton PDO.',
                'Configuration par .env et mode production (erreurs masquées, journaux, cookies sécurisés).',
                'Design system de 30 composants (cartes, graphiques, tableaux, alertes…) sur Tabler UI.',
                'Guide « ajouter une fonctionnalité » pas à pas et rapport d\'audit technique.',
            ] },
            { t: 'Sécurité', items: [
                'Échappement systématique (helper e()) et jeton CSRF vérifié par le routeur sur chaque POST.',
                'Requêtes préparées PDO exclusivement.',
                'Code métier hors de la racine web : seul /public est exposé.',
            ] },
            { t: 'Application restauration', items: [
                'Commande en ligne avec options produits et tunnel de commande à plusieurs modes de retrait.',
                'Écran cuisine, réservations et éditeur de plan de salle avec affectation des tables.',
                'Codes promo, cartes de fidélité, avis clients, factures imprimables.',
                'Moteur d\'analyse maison et rapports (Chart.js), recueil des consentements RGPD, journal d\'audit.',
            ] },
        ],
        stack: ['PHP', 'PDO', 'MySQL', 'JavaScript', 'Tabler UI', 'Chart.js', 'Mandrill'],
        links: [],
    },

    /* ------------------------------------------------------------------ PARKING */
    {
        id: 'park', name: 'Portail parking — MKI', short: 'MKI', cat: 'web', year: '2025',
        status: { kind: 'done', label: 'Stage · lead dev' },
        cover: { sig: 'LOTS · CSV', bg: '#1820b8', fg: '#c9ccff' },
        pitch: 'Stage chez MKI, en lead dev : plateforme de commercialisation de places de parking, de la base de données au déploiement.',
        tagline: 'Une plateforme de commercialisation de places de parking : catalogue, estimation, espace promoteur et import automatisé des stocks.',
        role: 'Lead développeur en stage chez MKI (pôle développement informatique, 2 mois) : front, back, base de données, hébergement et maintenance',
        metrics: [
            { n: 'Lead dev', l: 'en stage chez MKI, de la base au déploiement' },
            { n: '1 CSV', l: 'suffit pour publier tout un stock de lots' },
            { n: '0', l: 'ressaisie manuelle : l\'import nettoie tout' },
        ],
        need: 'Les lots à vendre arrivent sous forme de fichiers CSV hétérogènes. Il fallait les publier proprement, permettre aux acheteurs de se projeter, et offrir aux promoteurs un espace dédié.',
        delivered: 'Un portail PHP MVC sans framework, livré en lead dev pendant mon stage : catalogue de lots et de parkings, fiches détaillées, estimation, favoris, espace promoteur, comptes, emails automatiques, et une chaîne d\'import qui nettoie les CSV avant de les mettre en base. J\'en ai aussi assuré l\'hébergement et la maintenance.',
        value: [
            'Mise en ligne des stocks sans ressaisie : un fichier suffit.',
            'Un parcours acheteur complet : recherche, fiche, estimation, favoris, prise de contact.',
            'Livraison continue : chaque commit sur la branche cible est déployé automatiquement.',
        ],
        tech: [
            { t: 'Données', items: [
                'Chaîne d\'import CSV en classes dédiées : ouverture, filtrage, normalisation du type de lot et de l\'étage, insertion en base.',
                'PHP orienté objet, autoloader et routeur maison.',
            ] },
            { t: 'Sécurité', items: [
                'Sessions durcies : cookies HttpOnly, Secure et SameSite=Lax.',
            ] },
            { t: 'Intégrations & déploiement', items: [
                'Formulaire de contact avec envoi transactionnel (Mandrill) et journalisation des envois.',
                'Pipeline Bitbucket (git-ftp) : déploiement automatique sur le serveur à chaque commit.',
            ] },
            { t: 'Interface', items: [
                'Un parcours par profil (lots, parking, estimation, favoris, compte, promoteur), pages d\'erreur 404 / 500 dédiées.',
            ] },
        ],
        stack: ['PHP', 'MySQL', 'JavaScript', 'CSS', 'Bitbucket Pipelines', 'Mandrill'],
        links: [],
    },

    /* ------------------------------------------------------------------ ADP */
    {
        id: 'adp', name: 'ADP Assistant', short: 'ADP', cat: 'ext', year: '2026',
        status: { kind: 'private', label: 'Usage perso · v1.3' },
        cover: { sig: 'READ-ONLY', bg: '#0f1013', fg: '#c9ccff' },
        pitch: 'Assistant de pointage pour le portail RH MonADP : heure de départ, heures sup, anomalies et rappels jusque sur iPhone.',
        tagline: 'Un assistant de pointage qui transforme des heures brutes en décisions : à quelle heure partir, où en sont les heures sup, et un rappel au bon moment, même sur iPhone.',
        role: 'Conception, développement et tests, seul',
        metrics: [
            { n: '100+', l: 'tests automatisés (74 unitaires, 28 de bout en bout)' },
            { n: '0', l: 'écriture possible sur le portail RH : lecture seule garantie' },
            { n: 'PC + iPhone', l: 'rappels livrés même quand le PC dort' },
        ],
        need: 'Le portail RH affiche les pointages, mais ne calcule ni l\'heure de départ, ni l\'écart aux objectifs, ni les anomalies. Il fallait refaire ces calculs chaque jour à la main, et penser à pointer.',
        delivered: 'Une extension (et sa version userscript) qui lit les données déjà chargées par le portail et ajoute ce qui manque : heure de départ, objectifs d\'heures sup, statistiques, détection d\'anomalies, rappels sur PC et téléphone. Le tout sans jamais rien modifier côté RH.',
        value: [
            'Plus de calcul manuel : l\'heure de départ et le solde s\'affichent en temps réel.',
            'Moins d\'oublis de pointage grâce à des rappels livrés même si le PC est en veille.',
            'Sûr par conception : l\'outil est techniquement incapable de modifier quoi que ce soit dans le portail.',
        ],
        tech: [
            { t: 'Sécurité', items: [
                'Lecture seule garantie : méthode GET codée en dur et liste blanche de 5 endpoints.',
                'Aucun identifiant ni jeton stocké : réutilisation de la session ouverte, identifiant salarié détecté automatiquement.',
                'CSP limitée à deux domaines : zéro librairie, zéro CDN, zéro télémétrie.',
            ] },
            { t: 'Fonctionnel', items: [
                'Panneau à 6 onglets : Aujourd\'hui, Objectifs, Anomalies, Stats, Réglages, Diagnostic.',
                'Simulateur « et si je pars à… », gestion des absences et des exceptions de planning.',
                'Heures de départ arrondies à la minute supérieure, comme le système source.',
            ] },
            { t: 'Rappels multi-appareils', items: [
                'Planificateur central dans le service worker, recalcul chaque minute.',
                'Notifications iPhone via ntfy, avec une copie de secours programmée côté serveur si le PC dort.',
                'Conditions d\'envoi réglables (PC verrouillé, inactif depuis X minutes) et plafond quotidien de messages.',
            ] },
            { t: 'Qualité', items: [
                '74 tests unitaires (valeurs de référence, structures de données, rappels, modèles).',
                '28 vérifications E2E dans Chromium contre un portail simulé, session expirée comprise.',
            ] },
        ],
        stack: ['JavaScript', 'Manifest V3', 'Service Worker', 'CSP', 'ntfy', 'Userscript'],
        links: [],
        video: { src: '/assets/videos/adp-v2.mp4', poster: '/assets/videos/adp-v2.jpg' },
    },

    /* ------------------------------------------------------------------ FINTRACK */
    {
        id: 'fin', name: 'FinTrack', short: 'FinTrack', cat: 'web', year: '2026',
        status: { kind: 'wip', label: 'En cours' },
        cover: { sig: 'OPEN BANKING', bg: '#ffd9cc', fg: '#0f1013' },
        pitch: 'Tableau de bord financier connecté aux banques : transactions catégorisées, abonnements détectés, dépenses sur une carte.',
        tagline: 'Un tableau de bord financier qui se remplit tout seul : comptes bancaires connectés, transactions catégorisées, abonnements détectés, dépenses sur une carte.',
        role: 'Conception et développement full-stack (en cours)',
        metrics: [
            { n: '0', l: 'saisie manuelle : la banque remplit tout' },
            { n: 'Auto', l: 'catégorisation et détection des abonnements' },
        ],
        need: 'Les applications de budget sont payantes, opaques sur l\'usage des données bancaires, ou obligent à tout saisir à la main.',
        delivered: 'Une application React + TypeScript adossée à Supabase et connectée aux banques via l\'agrégateur Powens (open banking). La logique sensible tourne dans des Edge Functions côté serveur : le navigateur ne voit jamais les secrets d\'API.',
        value: [
            'Zéro saisie : les comptes et les transactions arrivent automatiquement.',
            'Lecture immédiate : solde global, dépenses du mois, catégorie principale.',
            'Les abonnements sont repérés tout seuls, pour couper ce qui ne sert plus.',
            'Une vision géographique de ses dépenses, sur une carte.',
        ],
        tech: [
            { t: 'Back-end', items: [
                'Edge Function powens-token : échange du code d\'autorisation contre un jeton, import automatique des comptes.',
                'Edge Function powens-webhook : réception des nouvelles transactions envoyées par la banque.',
                'Catégorisation automatique par règles marchands et détection des prélèvements récurrents.',
                'Schéma PostgreSQL versionné, secrets uniquement en variables d\'environnement serveur.',
            ] },
            { t: 'Front-end', items: [
                'React 19, TypeScript, React Router, contextes d\'authentification et de données.',
                'Carte des dépenses (React Leaflet / OpenStreetMap), géolocalisation et géocodage inverse (Nominatim).',
                'Mode démo qui simule tout le parcours bancaire.',
            ] },
        ],
        stack: ['React 19', 'TypeScript', 'Vite', 'Supabase', 'PostgreSQL', 'Deno', 'Powens', 'Leaflet'],
        links: [],
    },

    /* ------------------------------------------------------------------ COURSES & CUISINE */
    {
        id: 'recipes', name: 'Courses & Cuisine', short: 'Courses', cat: 'web', year: '2025',
        status: { kind: 'done', label: 'Projet d\'équipe' },
        cover: { sig: 'TEAM × 3', bg: '#eeeee9', fg: '#2430e6' },
        pitch: 'Application de listes de courses et de recettes, développée à trois. Ma part : le module Recettes et la structure du front React.',
        tagline: 'Une application de courses et de cuisine développée à trois, avec une vraie répartition des responsabilités, comme dans une équipe produit.',
        role: 'Développeur du module Recettes et de la structure du front React, en équipe de 3',
        metrics: [
            { n: '3 devs', l: 'un produit, des modules répartis comme en équipe produit' },
            { n: '1', l: 'commande Docker pour lancer front, API et base' },
        ],
        need: 'Livrer à trois une application JavaScript full-stack complète, avec une API, une base de données et une interface, sans se marcher dessus.',
        delivered: 'Une API Node.js / Express avec Sequelize et PostgreSQL, une interface React + Vite, le tout conteneurisé avec Docker Compose. J\'ai pris en charge les recettes de bout en bout et co-construit la structure du front.',
        value: [
            'Un parcours complet pour l\'utilisateur : listes de courses, recettes, ingrédients et catégories.',
            'Une base de travail reproductible : n\'importe qui lance l\'application avec Docker, sans rien installer.',
            'Une expérience de collaboration réelle : découpage en modules, intégration continue des contributions sur Git.',
        ],
        tech: [
            { t: 'Ma partie', items: [
                'Fiches recettes (titre, étapes, description) et leur lien avec les utilisateurs.',
                'Gestion de la visibilité : recettes privées ou publiques.',
                'Structure du frontend React (Vite), partagée avec un coéquipier.',
            ] },
            { t: 'Architecture du projet', items: [
                'API REST Node.js / Express, ORM Sequelize, PostgreSQL.',
                'Authentification par jetons JWT, migrations de base de données.',
                'Docker Compose : frontend, backend et base démarrés ensemble.',
            ] },
        ],
        stack: ['React', 'Vite', 'Node.js', 'Express', 'Sequelize', 'PostgreSQL', 'JWT', 'Docker'],
        links: [{ label: 'Code source', url: GH + 'node-react-site-project' }],
    },

    /* ------------------------------------------------------------------ GMAPSCRAPER */
    {
        id: 'gmap', name: 'GMapScraper', short: 'GMap', cat: 'tool', year: '2026',
        status: { kind: 'private', label: 'Outil desktop · V10' },
        cover: { sig: 'SCRAPE → MAP', bg: '#c9ccff', fg: '#1820b8' },
        pitch: 'Outil de prospection : repère les entreprises sans site web, puis les analyse sur carte et en statistiques.',
        tagline: 'Un outil de prospection qui repère automatiquement les entreprises sans site web et les place sur une carte : une liste de clients potentiels qualifiés, en quelques clics.',
        role: 'Conception et développement, seul',
        metrics: [
            { n: '100 %', l: 'des prospects trouvés n\'ont pas de site : des clients potentiels' },
            { n: 'V10', l: 'dix versions itérées sur l\'usage réel' },
        ],
        need: 'Trouver des entreprises sans site web (donc des clients potentiels pour un développeur) demande des heures de recherche manuelle, fiche par fiche.',
        delivered: 'Une application de bureau en Python qui pilote un navigateur, parcourt les résultats par type d\'entreprise, isole les établissements sans site et restitue tout dans un tableau de bord : statistiques, carte interactive et recherche.',
        value: [
            'Une liste de prospects qualifiés générée automatiquement.',
            'Le temps gagné est mesuré et affiché par l\'application.',
            'Un ciblage précis : quartiers et catégories les plus prometteurs mis en avant.',
        ],
        tech: [
            { t: 'Collecte', items: [
                'Playwright asynchrone (asyncio), plusieurs instances en parallèle.',
                'Balayage paramétrable par type d\'entreprise et profondeur, avec un mode continu.',
                'Tri avec / sans site, export CSV et JSON.',
            ] },
            { t: 'Tableau de bord', items: [
                'Interface CustomTkinter : compteurs animés, scans par heure, heure de pointe, taux de conversion, temps économisé.',
                'Carte Leaflet avec regroupement des marqueurs et filtres avec / sans site.',
                'Recherche floue par nom ou téléphone, notifications système.',
            ] },
        ],
        stack: ['Python', 'Playwright', 'asyncio', 'CustomTkinter', 'Leaflet', 'thefuzz'],
        links: [{ label: 'Code source', url: GH + 'GMapScraper' }],
        video: { src: '/assets/videos/gmap.mp4', poster: '/assets/videos/gmap.jpg' },
    },

    /* ------------------------------------------------------------------ JOBTRACKER */
    {
        id: 'job', name: 'JobTracker', short: 'JobTracker', cat: 'ext', year: '2026',
        status: { kind: 'done', label: 'v1.2' },
        cover: { sig: 'AUTO-DETECT', bg: '#0f1013', fg: '#eeeee9' },
        pitch: 'Un CRM de candidatures dans le navigateur : il reconnaît l\'offre que vous lisez et suit chaque candidature jusqu\'à la réponse.',
        tagline: 'Un CRM de candidatures dans le navigateur : il reconnaît l\'offre que vous lisez, la pré-remplit, et suit chaque candidature jusqu\'à la réponse.',
        role: 'Conception et développement, seul',
        metrics: [
            { n: '1 clic', l: 'pour enregistrer une candidature, sans copier-coller' },
            { n: '9', l: 'sites d\'emploi reconnus automatiquement' },
        ],
        need: 'Suivre des dizaines de candidatures dans un tableur, c\'est recopier à la main l\'entreprise, le poste et le lien de chaque offre, et finir par oublier qui relancer.',
        delivered: 'Une extension qui détecte une page d\'offre sur les principaux sites d\'emploi, pré-remplit la candidature, puis la suit dans un pipeline visuel, avec recherche et export. Toutes les données restent dans le navigateur.',
        value: [
            'Une candidature enregistrée en un clic, sans copier-coller.',
            'Un suivi clair : envoyée, en cours, entretien, relance, acceptée, refusée.',
            'Des données exportables à tout moment vers Excel, CSV ou JSON.',
        ],
        tech: [
            { t: 'Détection', items: [
                'Content script qui reconnaît LinkedIn, Indeed et Welcome to the Jungle par sélecteurs DOM, et 6 autres sites par mots-clés.',
                'Extraction automatique de l\'entreprise et de l\'intitulé du poste.',
            ] },
            { t: 'Application', items: [
                '6 statuts de candidature, relances, thème sombre.',
                'Recherche floue (Fuse.js) sur toutes les candidatures.',
                'Export CSV, JSON et Excel (SheetJS), stockage local du navigateur.',
            ] },
        ],
        stack: ['JavaScript', 'Manifest V3', 'Content scripts', 'Fuse.js', 'SheetJS'],
        links: [{ label: 'Code source', url: GH + 'JobTraquer-extention' }],
    },

    /* ------------------------------------------------------------------ SERVEUR */
    {
        id: 'srv', name: 'Serveur auto-hébergé', short: 'Serveur', cat: 'infra', year: '2026', wide: true,
        status: { kind: 'live', label: 'En production' },
        cover: { sig: '$ ssh prod', bg: '#1b1d22', fg: '#6be3a4', mono: true },
        pitch: 'L\'infrastructure Linux qui fait tourner trois applications en production : SASP, HPB et l\'API de ma to-do list. Administrée seul.',
        tagline: 'L\'infrastructure qui héberge mes applications en production : une machine Linux sécurisée et administrée de bout en bout, pour 0 € par mois.',
        role: 'Installation, sécurisation, déploiement et exploitation, seul',
        metrics: [
            { n: '0 €', l: 'par mois pour 3 applications en production' },
            { n: '3 / 65 535', l: 'ports ouverts sur Internet, pas un de plus' },
            { n: '~700', l: 'tentatives automatisées pour décrocher la machine' },
        ],
        need: 'Héberger plusieurs applications réelles sans budget, sans dépendre d\'une plateforme qui impose ses limites, et sans rien céder sur la sécurité.',
        delivered: 'Une machine virtuelle Ubuntu sur l\'offre gratuite d\'Oracle Cloud, que j\'ai obtenue, configurée et durcie moi-même. SASP, HPB et l\'API de synchronisation de ma to-do list y tournent, chacun isolé des autres.',
        value: [
            'Trois applications en ligne, avec HTTPS, pour un coût d\'hébergement nul.',
            'Une surface d\'attaque minimale et des correctifs de sécurité appliqués automatiquement.',
            'Des déploiements reproductibles : un script remet n\'importe quel site en état en une commande.',
        ],
        tech: [
            { t: 'Sécurité', items: [
                'SSH par clé uniquement, mot de passe désactivé, fail2ban sur SSH.',
                'Pare-feu iptables : seuls les ports 22, 80 et 443 sont ouverts.',
                'Apache sans signature de version, base de données joignable uniquement en local.',
                'Mises à jour de sécurité automatiques (unattended-upgrades).',
            ] },
            { t: 'Isolation', items: [
                'Un vhost, une base, un utilisateur SQL et un compte système par application.',
                'PHP-FPM 8.5 dédié pour HPB, PHP 8.3 pour les autres, sans interférence.',
                'Permissions de fichiers minimales, secrets (.env) lisibles par le seul service concerné.',
            ] },
            { t: 'Exploitation', items: [
                'Certificats HTTPS Let\'s Encrypt renouvelés automatiquement.',
                'Tâches planifiées par application, journaux séparés.',
                'Sauvegardes nocturnes (base + fichiers) conservées 14 jours et rapatriées chaque jour sur mon PC.',
            ] },
            { t: 'Automatisation', items: [
                'Scripts d\'installation et de mise à jour rejouables.',
                'La région Paris étant saturée, la machine a été obtenue par un script qui a retenté la création environ 700 fois.',
            ] },
        ],
        stack: ['Ubuntu 24.04', 'Apache', 'PHP-FPM', 'MariaDB', 'iptables', 'fail2ban', 'Let\'s Encrypt', 'Bash', 'Oracle Cloud'],
        links: [],
    },

    /* ------------------------------------------------------------------ BICHTTPD */
    {
        id: 'httpd', name: 'bichttpd', short: 'bichttpd', cat: 'infra', year: '2025',
        status: { kind: 'done', label: 'Terminé' },
        cover: { sig: 'C · TLS', bg: '#0f1013', fg: '#ff5b2e', mono: true },
        pitch: 'Un serveur web HTTP et HTTPS écrit en C, des sockets jusqu\'au chiffrement TLS avec OpenSSL.',
        tagline: 'Un serveur web HTTP et HTTPS écrit en C, des sockets jusqu\'au chiffrement TLS, pour comprendre ce qui se passe réellement sous Apache et Nginx.',
        role: 'Développement, seul',
        metrics: [
            { n: '644', l: 'lignes de C, des sockets jusqu\'au TLS' },
            { n: 'HTTPS', l: 'chiffrement natif via OpenSSL' },
        ],
        need: 'Utiliser Apache tous les jours sans savoir ce qu\'il fait vraiment : accepter une connexion, lire une requête, chiffrer un échange.',
        delivered: 'Un serveur web complet en C, qui sert des fichiers statiques en HTTP ou en HTTPS, avec journalisation, mode debug et un script d\'installation qui le range comme un vrai service système.',
        value: [
            'Une compréhension concrète du réseau et du TLS, réinvestie dans l\'administration de mon serveur de production.',
            'Un code commenté et pédagogique, lisible par quelqu\'un qui découvre le sujet.',
        ],
        tech: [
            { t: 'Réseau', items: [
                'Sockets POSIX, un processus par client (fork), enfants terminés sans zombies.',
                'Arrêt propre sur Ctrl+C et gestion de SIGPIPE.',
            ] },
            { t: 'TLS', items: [
                'OpenSSL : contexte partagé, poignée de main et échanges chiffrés par connexion.',
                'Même logique de traitement en HTTP et en HTTPS grâce à des lectures / écritures abstraites par pointeurs de fonction.',
            ] },
            { t: 'Service', items: [
                'Fichiers statiques, journal horodaté, mode debug.',
                'Script d\'installation qui compile en mode strict et crée une arborescence de service (usr/sbin, etc, var/log, srv/http).',
            ] },
        ],
        stack: ['C', 'Sockets POSIX', 'OpenSSL', 'Bash', 'Linux'],
        links: [{ label: 'Code source', url: GH + 'config-serveur' }],
    },

    /* ------------------------------------------------------------------ ATELIER IA */
    {
        id: 'ai', name: 'Atelier IA', short: 'Atelier IA', cat: 'tool', year: '2026', wide: true,
        status: { kind: 'live', label: 'En service tous les jours' },
        cover: { sig: 'AGENTS ⇄ iPHONE', bg: '#0f1013', fg: '#c9ccff' },
        pitch: 'Utiliser une IA, c\'est quelques clics. Ce qui compte, c\'est l\'infrastructure autour : des compétences maison, un garde-fou sur chaque commande, une config qui s\'installe seule, et des agents qui pilotent mon iPhone.',
        tagline: 'Un environnement de développement agentique construit autour de Claude Code : l\'IA travaille dans un cadre que j\'ai conçu, avec des règles, des outils et des garde-fous, jusque sur mon iPhone.',
        role: 'Conception, scripts, configuration et intégration, seul',
        metrics: [
            { n: '18', l: 'compétences d\'IA écrites sur mesure (audit, sécurité, infra…)' },
            { n: '0', l: 'commande hors du projet exécutée sans ma validation' },
            { n: 'USB', l: 'l\'agent pilote mon iPhone et crée mes automatisations' },
            { n: '1', l: 'ouverture de dossier pour tout réinstaller sur un nouveau PC' },
        ],
        need: 'Un assistant de code « nu » repart de zéro à chaque conversation, demande une confirmation à chaque commande, ne connaît ni mes serveurs ni mes conventions, et s\'arrête à l\'écran de l\'ordinateur. Tout ce temps perdu se paie sur chaque projet.',
        delivered: 'Un environnement complet et versionné autour de l\'agent : des compétences qui encodent mes méthodes (audit, sécurité, base de données, déploiement), une documentation vivante de mon infrastructure, un garde-fou qui filtre chaque commande, une configuration qui se réinstalle seule, et un pont USB qui donne à l\'agent la main sur mon iPhone. Plusieurs sessions s\'y répartissent le travail.',
        value: [
            'Des projets livrés beaucoup plus vite : HPB est passé du cahier des charges à la production en 48 h.',
            'Une IA encadrée : elle agit librement dans le projet, mais rien de sensible ne part sans validation.',
            'Le même environnement sur chaque machine, en une seule ouverture de dossier.',
            'L\'automatisation sort de l\'ordinateur : l\'agent configure lui-même mes Raccourcis et automatisations iPhone.',
        ],
        tech: [
            { t: 'Compétences sur mesure', items: [
                '18 compétences maison : backend et API, base de données, DevOps, sécurité offensive, assurance qualité, performance, SEO, audit final et remédiation, résolution de bugs…',
                'Une compétence « serveur » qui documente toute mon infrastructure (réseau, pare-feu, Apache, bases, sauvegardes, procédures) pour que l\'agent opère sans deviner : il n\'affirme que ce qu\'il a vérifié et n\'affiche jamais un secret.',
                'Méthodes imposées : preuve obligatoire, distinction entre fait vérifié et hypothèse, confirmation avant toute action irréversible.',
            ] },
            { t: 'Garde-fou & configuration', items: [
                'Hook PreToolUse (Node.js) qui analyse chaque commande shell : tout ce qui reste dans le projet passe, toute écriture hors périmètre ou action système (sudo, installation globale, registre) demande validation.',
                'Configuration portable versionnée dans un dépôt : ouvrir le dossier suffit pour que l\'agent installe compétences, hook, réglages et mods, en fusionnant sans rien écraser.',
                'Permissions nettoyées : uniquement des règles génériques, aucune autorisation ponctuelle oubliée.',
            ] },
            { t: 'Agents sur l\'iPhone', items: [
                'Pont USB entre l\'agent et l\'iPhone (outil open source Sidetap, tunnel go-ios et WebDriverAgent) installé et configuré sur Windows.',
                'L\'agent lit l\'écran, navigue et configure lui-même les Raccourcis et automatisations iOS : vraies alarmes dans l\'app Horloge et calendrier pour ma to-do list.',
                'Coordination multi-sessions : la session qui développe la to-do list délègue les tâches iPhone à la session connectée au téléphone.',
            ] },
            { t: 'Outillage', items: [
                'Mod d\'interface maison (TypeScript, testé) : bandeau des limites d\'usage, des tokens et de la durée, avec une lecture partagée entre toutes les sessions et une attente progressive en cas de surcharge.',
                'Connexions à GitHub, à mon serveur en SSH (lecture d\'abord) et à mes outils, pour que l\'agent travaille sur le vrai contexte.',
            ] },
        ],
        stack: ['Claude Code', 'MCP', 'Hooks', 'Node.js', 'TypeScript', 'Python', 'go-ios', 'WebDriverAgent', 'Raccourcis iOS'],
        links: [],
    },

    /* ------------------------------------------------------------------ AGENT IA */
    {
        id: 'agent', name: 'Agent Document Analyzer', short: 'Agent IA', cat: 'tool', year: '2026',
        status: { kind: 'done', label: 'Terminé' },
        cover: { sig: 'ReAct', bg: '#2430e6', fg: '#eeeee9' },
        pitch: 'Agent IA qui lit des documents financiers en vrac, délègue les calculs à des outils et ramène tout en euros.',
        tagline: 'Un agent IA fiable sur des données financières : le modèle raisonne, mais les calculs et les conversions sont confiés à du code vérifiable.',
        role: 'Conception et développement, seul',
        metrics: [
            { n: '100 %', l: 'des calculs faits par du code vérifiable, pas par le modèle' },
            { n: '0', l: 'eval() : exécution sûre via l\'arbre syntaxique' },
        ],
        need: 'Un modèle de langage lit très bien un document, mais calcule mal et invente volontiers des taux de change. Impossible de lui confier des chiffres financiers tel quel.',
        delivered: 'Un agent en Python construit sur l\'architecture ReAct : il raisonne, demande un outil au format JSON, observe le résultat, et recommence jusqu\'à la réponse. Les calculs et les conversions passent par des outils écrits en code, testés et sûrs.',
        value: [
            'Des résultats chiffrés justes, car aucun calcul n\'est laissé au modèle.',
            'Des documents mal structurés exploités sans préparation manuelle.',
            'Une architecture extensible : ajouter un outil ne touche pas à l\'agent.',
        ],
        tech: [
            { t: 'Agent', items: [
                'Boucle ReAct (pensée, action, observation), actions exprimées en JSON pour un déclenchement déterministe.',
                'Registre d\'outils injecté au démarrage : testable, et facile à simuler.',
                'Pattern matching Python 3.10+ (match / case) sur les états de l\'agent.',
            ] },
            { t: 'Outils & données', items: [
                'Calculatrice sûre via l\'arbre syntaxique de Python (ast), sans eval().',
                'Normalisation des devises en EUR (source de taux avec repli simulé).',
                'Ingestion tolérante : CSV approximatif, clé-valeur ou texte libre convertis en JSON, sans perte de fragment.',
            ] },
            { t: 'Qualité', items: [
                'Classe abstraite commune aux outils, tests unitaires de l\'agent et des outils, journal de conception.',
            ] },
        ],
        stack: ['Python', 'LLM', 'ReAct', 'ast', 'Tests unitaires'],
        links: [{ label: 'Code source', url: GH + 'Python-AI' }],
    },

    /* ------------------------------------------------------------------ QUICKPASTE */
    {
        id: 'qp', name: 'QuickPaste', short: 'QuickPaste', cat: 'ext', year: '2026',
        status: { kind: 'done', label: 'v1.1' },
        cover: { sig: '⌘ V', bg: '#1820b8', fg: '#eeeee9' },
        pitch: 'Bibliothèque de textes réutilisables, collés en un clic dans n\'importe quel champ du web.',
        tagline: 'Une bibliothèque de textes réutilisables qui se colle en un clic dans n\'importe quel champ du web : emails, réponses types, extraits de code.',
        role: 'Conception et développement, seul',
        metrics: [
            { n: '1 clic', l: 'pour coller un texte dans n\'importe quel champ du web' },
            { n: '3', l: 'permissions seulement : l\'onglet actif, à la demande' },
        ],
        need: 'Retaper ou rechercher sans cesse les mêmes messages, réponses types et extraits de code fait perdre un temps considérable sur une journée.',
        delivered: 'Une extension qui stocke, organise et injecte directement ses textes dans le champ actif de n\'importe quelle page, avec un éditeur dédié et un import / export pour changer de machine.',
        value: [
            'Des minutes gagnées chaque jour sur les réponses répétitives.',
            'Une bibliothèque portable d\'un ordinateur à l\'autre.',
            'Des permissions minimales : l\'extension n\'agit que sur l\'onglet actif, à la demande.',
        ],
        tech: [
            { t: 'Injection', items: [
                'chrome.scripting.executeScript sur l\'onglet actif : détection des champs input, textarea et contentEditable.',
                'Insertion à la position du curseur, puis événement input déclenché pour que les sites et frameworks détectent la saisie.',
            ] },
            { t: 'Organisation', items: [
                'Recherche instantanée, tri automatique, éditeur et page d\'options dédiés.',
                'Import / export JSON, stockage local, interface traduite FR / EN.',
            ] },
        ],
        stack: ['JavaScript', 'Manifest V3', 'Chrome Scripting API', 'i18n'],
        links: [{ label: 'Code source', url: GH + 'QuickPaste-extention' }],
    },

    /* ------------------------------------------------------------------ CONVERTISOR */
    {
        id: 'conv', name: 'Convertisor', short: 'Convertisor', cat: 'ext', year: '2025',
        status: { kind: 'done', label: 'v1.0' },
        cover: { sig: 'km → mi', bg: '#ff5b2e', fg: '#0f1013' },
        pitch: 'Convertisseur d\'unités instantané, dans la barre du navigateur et 100 % hors ligne.',
        tagline: 'Un convertisseur d\'unités instantané, disponible dans la barre du navigateur et 100 % hors ligne.',
        role: 'Conception et développement, seul',
        metrics: [
            { n: '100 %', l: 'hors ligne : rien ne sort du navigateur' },
            { n: '5', l: 'grandeurs converties à la frappe' },
        ],
        need: 'Convertir une unité voulait dire ouvrir un onglet, chercher, et perdre le fil de ce qu\'on faisait.',
        delivered: 'Une extension légère qui convertit à la frappe longueur, masse, volume, température et vitesse, sans aucun serveur.',
        value: [
            'Une réponse immédiate, sans quitter la page en cours.',
            'Aucune donnée envoyée nulle part : tout est calculé localement.',
        ],
        tech: [
            { t: 'Application', items: [
                'Calcul en direct à la frappe, conversions affines pour la température.',
                'Préférences enregistrées, page d\'options dédiée.',
                'Une seule permission (storage) et interface traduite FR / EN.',
            ] },
        ],
        stack: ['JavaScript', 'Manifest V3', 'i18n'],
        links: [{ label: 'Code source', url: GH + 'convertisor-extention' }],
    },

    /* ------------------------------------------------------------------ RESTAURANT */
    {
        id: 'resto', name: 'Site restaurant', short: 'Restaurant', cat: 'web', year: '2025',
        status: { kind: 'done', label: 'Terminé' },
        cover: { sig: 'PHP · MVC', bg: '#0f1013', fg: '#ff5b2e' },
        pitch: 'Site de restaurant en PHP orienté objet, architecture MVC écrite sans framework.',
        tagline: 'Un site de restaurant en PHP orienté objet, construit sans framework pour maîtriser chaque couche d\'une application web.',
        role: 'Conception et développement',
        metrics: [
            { n: '0', l: 'framework : routeur et MVC conçus sur mesure' },
            { n: '1 CSV', l: 'pour mettre à jour toute la carte' },
        ],
        need: 'Comprendre ce qu\'apporte un framework en le réécrivant soi-même, sur un cas concret : la vitrine et la gestion d\'un restaurant.',
        delivered: 'Une application MVC complète : vitrine, menus, restaurants, comptes, tableau de bord et import de la carte depuis un CSV. Cette architecture a ensuite servi de base au Portail parking.',
        value: [
            'Une gestion de la carte simplifiée : un CSV suffit pour mettre les menus à jour.',
            'Des fondations sécurisées dès la première version.',
        ],
        tech: [
            { t: 'Architecture', items: [
                'Front controller, routeur, contrôleurs, vues partielles, classes métier et autoloader.',
            ] },
            { t: 'Sécurité', items: [
                'Mots de passe hachés (password_hash / password_verify), jetons CSRF, requêtes préparées PDO.',
                'Échappement systématique des sorties, sessions HttpOnly / Secure / SameSite.',
            ] },
        ],
        stack: ['PHP', 'MySQL', 'PDO', 'MVC', 'HTML / CSS'],
        links: [], // dépôt privé : remettre le lien s'il devient public
    },

    /* ------------------------------------------------------------------ PORTFOLIO */
    {
        id: 'folio', name: 'Ce portfolio', short: 'Portfolio', cat: 'web', year: '2026', wide: true,
        status: { kind: 'live', label: 'En ligne' },
        cover: { sig: '0 FRAMEWORK', bg: '#2430e6', fg: '#eeeee9' },
        pitch: 'HTML, CSS et JavaScript, sans framework ni template. La démo de chiffrement du haut de page est réelle.',
        tagline: 'Un portfolio qui démontre au lieu d\'affirmer, sans framework ni template.',
        role: 'Direction artistique, conception et développement',
        metrics: [
            { n: '0', l: 'framework, template ou librairie JS' },
            { n: 'AES-256', l: 'chiffrement réel exécuté en haut de page' },
            { n: 'FR ⇄ EN', l: 'bascule de langue en un tsunami' },
        ],
        need: 'Un portfolio qui ressemble à tous les autres ne dit rien de celui qui l\'a fait.',
        delivered: 'Une page qui montre au lieu de raconter : une vraie démo de chiffrement, des schémas d\'architecture animés, des fiches projet détaillées et une matrice qui relie chaque compétence au projet qui la prouve.',
        value: [
            'Un recruteur voit les preuves en quelques secondes, puis peut creuser chaque projet.',
            'Ajouter un projet revient à ajouter un objet dans un fichier.',
        ],
        tech: [
            { t: 'Front-end', items: [
                'Chiffrement Web Crypto (PBKDF2 + AES-GCM) exécuté en direct dans le navigateur.',
                'Typographie variable (axes de largeur et de graisse) qui réagit au curseur.',
                'Fiches dans un élément dialog natif, défilement de la page bloqué pendant la lecture.',
                'Animations désactivées si l\'utilisateur préfère réduire les mouvements.',
            ] },
        ],
        stack: ['HTML', 'CSS', 'JavaScript', 'Web Crypto'],
        links: [{ label: 'Code source', url: GH + 'portfolio' }],
    },
];

const CATS = { ext: 'Extension', web: 'Site · SaaS', tool: 'Outil · IA', infra: 'Infra · Système' };

/* Petits dépôts, listés sous la grille */
const MORE = [
    { name: 'Shopping List 98', what: 'Listes de courses en Flask avec une interface Windows 98 : bcrypt, verrouillage après 5 échecs, contrôle d\'accès par ressource.', stack: 'Python · Flask · SQLite', url: GH + 'shopping-list_windows98' },
    { name: 'Quick-Calc', what: 'Exercice de tests : unitaires et d\'intégration avec pytest, intégration continue sur GitHub.', stack: 'Python · pytest · CI', url: GH + 'swe-testing-assignment' },
    { name: 'Hyrule WIKI', what: 'Calculateur de recettes pour Zelda : Breath of the Wild, avec son moteur de cuisine.', stack: 'JavaScript', url: GH + 'Hyrule-WIKI' },
];

/* Compétence → projets qui la prouvent */
const SKILLS = [
    ['PHP', ['hpb', 'sasp', 'saas', 'park', 'todo', 'resto']],
    ['SQL (MariaDB, MySQL, PostgreSQL)', ['hpb', 'sasp', 'saas', 'park', 'todo', 'fin', 'recipes', 'resto', 'srv']],
    ['JavaScript (sans framework)', ['hpb', 'sasp', 'saas', 'park', 'todo', 'adp', 'job', 'qp', 'conv', 'folio']],
    ['HTML / CSS', ['hpb', 'sasp', 'saas', 'park', 'todo', 'adp', 'fin', 'recipes', 'job', 'qp', 'conv', 'resto', 'folio']],
    ['React', ['fin', 'recipes']],
    ['TypeScript', ['fin']],
    ['Node.js, Express', ['recipes']],
    ['Python', ['hpb', 'sasp', 'gmap', 'agent']],
    ['C, sockets, TLS', ['httpd']],
    ['Conception d\'API', ['hpb', 'sasp', 'todo', 'fin', 'recipes']],
    ['Rôles, droits & journal d\'audit', ['hpb', 'sasp', 'saas']],
    ['Sécurité applicative', ['hpb', 'sasp', 'saas', 'todo', 'adp', 'resto', 'httpd', 'srv', 'ai']],
    ['Cryptographie (Web Crypto, TLS)', ['todo', 'httpd', 'folio']],
    ['Extensions navigateur (MV3)', ['todo', 'adp', 'job', 'qp', 'conv']],
    ['PWA, Service Workers, Web Push', ['todo']],
    ['Bots & API Discord', ['hpb']],
    ['IA : agents, outillage, garde-fous', ['ai', 'agent']],
    ['Automatisation iOS (Raccourcis)', ['ai', 'adp']],
    ['Supabase, Edge Functions', ['fin']],
    ['Tests automatisés (unitaires, E2E)', ['todo', 'hpb', 'sasp', 'agent']],
    ['Automatisation navigateur (Playwright)', ['todo', 'gmap']],
    ['Linux, Apache, administration serveur', ['srv', 'hpb', 'sasp', 'todo', 'httpd']],
    ['Déploiement & CI/CD', ['hpb', 'sasp', 'todo', 'park', 'srv']],
    ['Docker', ['todo', 'recipes']],
    ['Travail en équipe sur Git', ['recipes']],
    ['Internationalisation (FR / EN)', ['todo', 'qp', 'conv']],
];
