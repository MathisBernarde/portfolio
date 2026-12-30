/* ==========================================================================
   TRADUCTIONS
   - Le français est écrit directement dans index.html (bon pour le référencement
     et si JavaScript est coupé). app.js le mémorise au chargement.
   - EN : la version anglaise des éléments marqués data-i18n / data-i18n-attr.
   - T  : les textes générés par le script, dans les deux langues.
   - TIMELINE : la frise « Parcours ».
   ========================================================================== */

const EN = {
    skip: 'Skip to projects',
    nav_label: 'Main navigation',
    nav_flag: 'Highlights',
    nav_projects: 'Projects',
    nav_skills: 'Skills',
    nav_path: 'Journey',
    nav_contact: 'Contact',
    menu: 'Menu',
    top_cta: 'Get in touch',

    hero_kicker: 'Full-stack developer · Intranets · SaaS · Extensions · Infra',
    hero_lead: 'I build tools that actually get used: intranets <em>running in production</em>, end-to-end encrypted web apps, and the servers they run on.',
    hero_sub: 'From the first commit to deployment: interface, API, database, tests, security. The code is on GitHub.',
    hero_cta1: 'See the projects',
    hero_cta2: 'Get in touch',

    crypto_title: 'Live demo · encryption',
    crypto_in: 'What you type',
    crypto_out: 'What my server receives',
    crypto_foot: 'Key derived with PBKDF2 (600,000 iterations) and encryption performed <strong>in your browser</strong>. Same principle as my <a href="#phare">to-do list</a> sync: the server never sees the content.',

    proofs_label: 'Key figures',
    proof1: 'from specification to production, for an intranet of ~26,000 lines',
    proof2: 'production applications on a server I run alone, for €0 a month',
    proof3: 'automated tests locking down a single project',
    proof4: 'end-to-end encryption between browser and iPhone',

    flag_eyebrow: 'Highlight · 2026 · v2.5.2',
    flag_title: 'A to-do list.<br><span class="muted">Then encrypted sync, an iPhone app and a server.</span>',
    flag_s1: 'Problem',
    flag_p1: 'Task managers are either too heavy or force you to create an account with someone else. I wanted my tasks in the browser toolbar <em>and</em> on my phone, without anyone else being able to read them.',
    flag_s2: 'Decisions',
    flag_list: '<li><strong>Offline first:</strong> every device keeps its data and works without a network.</li>'
        + '<li><strong>On-device encryption:</strong> AES-256-GCM. The server only stores unreadable blobs.</li>'
        + '<li><strong>The password never leaves the device:</strong> PBKDF2 derives two keys, only one is sent.</li>'
        + '<li><strong>One codebase:</strong> the extension popup becomes the iPhone PWA at build time.</li>'
        + '<li><strong>Field-level merge:</strong> the latest edit of each field wins.</li>',
    flag_s3: 'Result',
    flag_p3: 'Folders, recurrence, subtasks, calendar (.ics), Web Push reminders, notes locked with Face ID / Windows Hello, import/export, FR/EN. Backed by a ~170-test suite running on a fresh Chromium every time, and a security audit where every finding has a test.',
    flag_code: 'Source code ↗',
    sheet_open: 'Full case study',

    arch_label: 'Architecture of the encrypted sync',
    arch_browser: 'Browser',
    arch_ext: 'Chrome extension',
    arch_clear: '“Call the dentist”',
    arch_server: 'Server',
    arch_blind: 'sees: ▒▒▒▒▒▒▒▒▒▒▒▒',
    arch_phone: 'Phone',
    arch_cap: 'The text only exists in plain form on your devices. In between: encrypted blobs only.',
    stack_label: 'Project technologies',

    hpb_eyebrow: 'Highlight · Intranet in production · 2026',
    hpb_title: 'A whole intranet.<br><span class="muted">And a Discord bot that obeys it.</span>',
    hpb_lead: 'HPB is the private intranet of a player group on a GTA RP server: members, ranks, stock, vehicles, map, votes, relations with other groups. Written in framework-free PHP, it is wired to the group\'s Discord server through a Python bot.',
    flow_label: 'The website decides, the bot executes',
    flow_site: 'Website',
    flow_site_n: 'decides and writes',
    flow_api: 'internal API',
    flow_key: 'secret key',
    flow_bot_n: 'posts, never touches the database',
    hpb_modules: '<li><span class="mono">Accounts &amp; ranks</span>Sign in with Discord, ranks synced both ways.</li>'
        + '<li><span class="mono">Permissions</span>26 permissions plus a hierarchy rule: you only act below yourself.</li>'
        + '<li><span class="mono">Stock &amp; movements</span>Approved on the website or with one button on Discord.</li>'
        + '<li><span class="mono">Votes</span>Anonymous by design: no row links a member to their choice.</li>'
        + '<li><span class="mono">Map</span>Filtered by role inside the SQL query: nothing restricted reaches the browser.</li>'
        + '<li><span class="mono">Relations</span>Group diagram, with links drawn so they never pass under a group.</li>'
        + '<li><span class="mono">Recycle bin</span>7-day restore, then anonymised deletion.</li>'
        + '<li><span class="mono">Audit log</span>Every significant action is logged with its author.</li>'
        + '<li><span class="mono">Security</span>Strict CSP, CSRF, origin checks, and every route guarded, enforced by tests.</li>',
    hpb_figures: '<div><dt class="mono">from spec to production</dt><dd>48 h</dd></div>'
        + '<div><dt class="mono">lines of code</dt><dd>~26k</dd></div>'
        + '<div><dt class="mono">framework</dt><dd>0</dd></div>'
        + '<div><dt class="mono">Discord bot in service</dt><dd>24/7</dd></div>',
    hpb_demo: 'Private code · request a demo →',

    hub_eyebrow: 'Everything I build',
    hub_title: 'Projects',
    now_label: 'In progress',
    now_text: 'FinTrack: budgeting with automatic bank connection (Powens) and a spending map.',
    filters_label: 'Filter projects',
    f_all: 'All',
    f_ext: 'Extensions',
    f_web: 'Websites, SaaS &amp; intranets',
    f_tool: 'AI, tools &amp; automation',
    f_infra: 'Infra &amp; systems',
    more_title: 'Also on GitHub',

    skills_eyebrow: 'Not a wall of logos',
    skills_title: 'Every skill,<br><span class="muted">with the project that proves it.</span>',
    matrix_caption: 'Skills by project',
    skills_hint: 'Click a skill to see the projects that prove it.',
    skills_also: 'Also practised at school or on my own: Arduino, MongoDB, Kali Linux.',

    path_eyebrow: 'Education, experience, projects',
    path_title: 'Journey',
    lane_edu: 'Education',
    lane_work: 'Experience',
    lane_proj: 'Projects',
    path_label: 'Timeline',

    about_eyebrow: 'Who builds all this',
    about_title: 'I start from a real problem.<br><span class="muted">Usually my own.</span>',
    about_p1: 'Almost everything on this page started from an annoyance: converting a unit without opening a tab, tracking my job applications, knowing when I can leave work. I write the tool, use it every day, then make it solid: tests, security, deployment.',
    about_p2: 'A Computer Science and Digital Bachelor student at ESILV, I like understanding every layer: framework-free JavaScript when it is enough, React and TypeScript when it is needed, PHP and SQL on the server, and the Linux machine underneath.',
    about_cta: 'Let\'s work together',
    about_cv: 'Get my CV',

    contact_l1: 'A project?',
    contact_l2: 'Write to me.',
    mail_label: 'My email address',
    mail_show: 'Show my email',
    mail_hint: 'Hidden from bots · one click to reveal it',
    ph_name: 'First Last',
    ph_email: 'you@company.com',
    lang_hint: 'This site is also available in French',
    lang_hint_fr: 'This site is also available in English', // page française, navigateur pas en français
    close: 'Close',
    mail_copy: 'Copy',
    mail_write: 'Open my mail app',
    contact_note: 'The form is still the easiest way: it lands straight in my inbox.',
    form_type: 'This is about',
    form_t1: 'An opportunity',
    form_t2: 'A project',
    form_t3: 'My CV',
    form_t4: 'Something else',
    form_name: 'Name',
    err_name: 'Please enter your name.',
    err_email: 'This address does not look valid.',
    err_msg: 'A few more words please: complete the template.',
    form_privacy: 'Your details are only used to reply to you. They are never sold or used for anything else.',
    form_send: 'Send',

    footer_made: 'No framework, no template.',
    footer_top: 'Back to top ↑',
    footer_privacy: 'Privacy',
    footer_legal: 'Legal notice',
    lg_title: 'Legal notice',
    lg_pub_t: 'Publisher',
    lg_pub: 'Mathis Bernardé, as a private individual, also responsible for the publication. Contact: the contact form on this site.',
    lg_host_t: 'Hosting',
    lg_host: 'On a server I run myself, rented from Oracle France SAS (Oracle Cloud Infrastructure), 15 boulevard Charles de Gaulle, 92700 Colombes, France, +33&nbsp;1&nbsp;57&nbsp;60&nbsp;20&nbsp;20. Data centre: Paris region.',
    lg_domain_t: 'Domain name',
    lg_domain: 'mathis-bernarde.fr, registered with OVH SAS, 2 rue Kellermann, 59100 Roubaix, France.',
    lg_ip_t: 'Intellectual property',
    lg_ip: 'The source code is public on GitHub under the MIT licence: it may be reused with credit to its author. The texts, photo, videos and logo remain my property and may not be reused without my permission. Fonts Archivo, Geist and Geist Mono: SIL Open Font License 1.1.',
    lg_data_t: 'Personal data',
    lg_data: 'What is measured, how long it is kept and how to opt out: “Privacy” window, at the bottom of every page.',
    pv_title: 'Privacy',
    pv_lead: 'No cookies, no ads, no third-party analytics. I measure what helps me improve this site myself, on my own server.',
    pv_what_t: 'What is measured',
    pv_what: 'Pages, sections and case studies viewed, time spent, how long the project videos are watched, clicks (the element clicked and the position in %), scroll depth, contact form steps (never what you type), loading speed, technical errors, referring site, country, network (the name of the provider or organisation, for example “Orange” or a company), device type, browser, language, the first gesture used (mouse, click, touch, keyboard or wheel, never what is typed) and whether the browser is technically consistent (its engine and system compared with what it claims), to filter out bots, and whether you come back (visit number, days since the previous one).',
    pv_how_t: 'How',
    pv_how: 'No cookies. Your browser keeps one small counter with no identifier: how many times you have visited and the day of your last visit, to know whether visitors come back. It is erased after 13 months, or as soon as you choose “Do not measure me”. During a visit, the tab also keeps a random number, erased when the tab is closed, to link the pages you view (a case study, then the home page) into a single visit. On the server, an anonymous fingerprint is recomputed every day with a random salt deleted the next day. Your IP address is only used to infer the country and the network, and is never stored.',
    pv_links_t: 'Application links',
    pv_links: 'If you arrived through a short link sent with a job application (for example <span class="mono">mathis-bernarde.fr/k7f2</span>), the visit is attached to that application, meaning the company, with no name or contact details. The link code stays in the counter for 90 days, so that a later visit is attached to it too. If you write to me through the form during those 90 days, the message mentions that link.',
    pv_keep_t: 'Retention',
    pv_keep: 'Visit details: 13 months. Daily statistics: 25 months. Hosting: my server in Paris (Oracle Cloud). Nothing is sold or shared.',
    pv_form_t: 'Contact form',
    pv_form: 'Messages go through Web3Forms, which forwards them to me by email. They are only used to reply to you.',
    pv_rights_t: 'Your rights',
    pv_rights: '“Do Not Track” and “Global Privacy Control” are honoured: with them, nothing is sent or kept in your browser. For any question, write to me through the form.',
    sheet_close: 'Close the case study',
};

/* Textes produits par le script */
const T = {
    fr: {
        title: 'Mathis Bernardé — Développeur full-stack',
        desc: 'Mathis Bernardé, développeur full-stack. Intranets en production, applications web chiffrées de bout en bout, extensions navigateur, serveurs auto-hébergés. Projets, code et contact.',
        away: 'Mathis Bernardé · on reprend ?',
        locale: 'fr-FR',

        cryptoDefault: 'Appeler le dentiste jeudi 14h',
        cryptoDeriving: 'dérivation de la clé…',
        cryptoReady: (ms) => `clé dérivée en ${ms} ms`,
        cryptoNote: (a, b) => `// ${a} octets en clair → ${b} envoyés (IV 12 + tag 16)`,
        cryptoNo: 'Web Crypto indisponible ici (page à ouvrir en https)',

        seeSheet: 'Voir la fiche →',
        need: 'Le besoin', delivered: 'Ce que j\'ai livré', value: 'Ce que ça apporte', tech: 'Sous le capot',
        stack: 'Technologies', role: 'Mon rôle', talk: 'Parler de ce projet',
        privateCode: 'Code privé · accès ou démo sur demande',
        prev: '← Précédent', next: 'Suivant →', others: 'Autres projets',
        videoSoon: 'Vidéo de présentation · bientôt en ligne',
        videoTitle: 'présentation',
        videoWait: 'En attendant la vidéo, je vous montre le projet en direct :',
        videoAsk: 'demander une démo →',
        videoLabel: (n) => `Vidéo de présentation : ${n}`,

        skillFilter: 'Compétence', skillClear: 'Retirer ce filtre', skillGo: 'Voir les projets', skillN: (n) => `${n} projet${n > 1 ? 's' : ''}`, skillsMore: (n) => `Voir les ${n} autres compétences ↓`,
        skill: 'Compétence', count: 'Nombre de projets', openSheet: (n) => `Ouvrir la fiche ${n}`, yes: 'oui',
        privateRepo: ' · privé',

        today: 'Aujourd\'hui',
        seeProject: 'Voir la fiche du projet →',

        mailCopied: 'adresse copiée ✓',
        mailHint: 'cliquer sur « Copier » ou écrire directement',

        sending: 'Envoi en cours…',
        sent: 'Message bien reçu. Je te réponds très vite.',
        missing: 'Il manque quelque chose : regarde les champs en orange.',
        failed: 'L\'envoi a échoué. Réessaie dans un instant, ou contacte-moi sur LinkedIn.',
        tooFast: 'Doucement : attends quelques secondes avant d\'envoyer.',
        tooMany: 'Tu as déjà envoyé plusieurs messages. Réessaie dans quelques minutes.',
        subject: (type, name) => `Portfolio · ${type} · ${name}`,
        types: { opportunity: 'Opportunité', project: 'Projet', cv: 'Demande de CV', other: 'Autre' },

        prefill: {
            types: {
                opportunity: 'Bonjour Mathis,\n\nJe vous contacte pour une opportunité.\n- Entreprise : \n- Poste (stage, alternance, CDI, freelance) : \n- Date de début : \n\n',
                project: 'Bonjour Mathis,\n\nJ\'ai un projet à vous proposer.\n- Le projet en deux phrases : \n- Délai souhaité : \n- Budget indicatif : \n\n',
                cv: 'Bonjour Mathis,\n\nPourriez-vous m\'envoyer votre CV ?\n- Entreprise : \n- Poste ou contexte : \n\n',
                other: 'Bonjour Mathis,\n\n',
            },
            demo: (p) => `Bonjour Mathis,\n\nJ'aimerais voir une démo de « ${p} ».\n\n`,
            talk: (p) => `Bonjour Mathis,\n\nJ'ai découvert « ${p} » sur votre portfolio et j'aimerais en savoir plus.\n\n`,
            console: 'Bonjour Mathis,\n\nJe suis passé par la console de ton portfolio.\n\n',
        },
        privacy: {
            on: 'Mesure active sur ce navigateur.',
            off: 'Vous avez choisi de ne pas être mesuré : rien n\'est envoyé, le compteur de visites est effacé.',
            dnt: 'Votre navigateur demande à ne pas être suivi : rien n\'est envoyé.',
            local: 'Version locale : rien n\'est envoyé.',
            stop: 'Ne pas être mesuré',
            resume: 'Réactiver la mesure',
        },
        console: {
            hello: 'Tu lis le code ? Alors on parle le même langage.',
            body: 'Ce site est fait en HTML, CSS et JavaScript, sans framework ni dépendance.\nLe code est public : https://github.com/MathisBernarde/portfolio',
            cta: 'Tape hire() pour m\'écrire directement.',
            hint: 'Et il reste d\'autres secrets sur le site…',
            done: '→ Formulaire ouvert et pré-rempli. À tout de suite.',
        },
    },
    en: {
        title: 'Mathis Bernardé — Full-stack developer',
        desc: 'Mathis Bernardé, full-stack developer. Intranets in production, end-to-end encrypted web apps, browser extensions, self-hosted servers. Projects, code and contact.',
        away: 'Mathis Bernardé · shall we continue?',
        locale: 'en-GB',

        cryptoDefault: 'Call the dentist Thursday 2pm',
        cryptoDeriving: 'deriving the key…',
        cryptoReady: (ms) => `key derived in ${ms} ms`,
        cryptoNote: (a, b) => `// ${a} bytes in plain text → ${b} sent (IV 12 + tag 16)`,
        cryptoNo: 'Web Crypto unavailable here (open the page over https)',

        seeSheet: 'Open case study →',
        need: 'The need', delivered: 'What I delivered', value: 'What it brings', tech: 'Under the hood',
        stack: 'Technologies', role: 'My role', talk: 'Talk about this project',
        privateCode: 'Private code · access or demo on request',
        prev: '← Previous', next: 'Next →', others: 'Other projects',
        videoSoon: 'Presentation video · coming soon',
        videoTitle: 'presentation',
        videoWait: 'Until the video is out, I can show you the project live:',
        videoAsk: 'request a demo →',
        videoLabel: (n) => `Presentation video: ${n}`,

        skillFilter: 'Skill', skillClear: 'Remove this filter', skillGo: 'See the projects', skillN: (n) => `${n} project${n > 1 ? 's' : ''}`, skillsMore: (n) => `See the other ${n} skills ↓`,
        skill: 'Skill', count: 'Number of projects', openSheet: (n) => `Open the ${n} case study`, yes: 'yes',
        privateRepo: ' · private',

        today: 'Today',
        seeProject: 'Open the project case study →',

        mailCopied: 'address copied ✓',
        mailHint: 'click “Copy” or write directly',

        sending: 'Sending…',
        sent: 'Message received. I will get back to you very soon.',
        missing: 'Something is missing: check the fields in orange.',
        failed: 'Sending failed. Try again in a moment, or reach me on LinkedIn.',
        tooFast: 'Easy: wait a few seconds before sending.',
        tooMany: 'You have already sent several messages. Try again in a few minutes.',
        subject: (type, name) => `Portfolio · ${type} · ${name}`,
        types: { opportunity: 'Opportunity', project: 'Project', cv: 'CV request', other: 'Other' },

        prefill: {
            types: {
                opportunity: 'Hello Mathis,\n\nI am reaching out about an opportunity.\n- Company: \n- Role (internship, work-study, full-time, freelance): \n- Start date: \n\n',
                project: 'Hello Mathis,\n\nI have a project for you.\n- The project in two sentences: \n- Timeline: \n- Indicative budget: \n\n',
                cv: 'Hello Mathis,\n\nCould you send me your CV?\n- Company: \n- Role or context: \n\n',
                other: 'Hello Mathis,\n\n',
            },
            demo: (p) => `Hello Mathis,\n\nI would like to see a demo of “${p}”.\n\n`,
            talk: (p) => `Hello Mathis,\n\nI came across “${p}” on your portfolio and would like to know more.\n\n`,
            console: 'Hello Mathis,\n\nI found my way through your portfolio\'s console.\n\n',
        },
        privacy: {
            on: 'Measurement is on in this browser.',
            off: 'You chose not to be measured: nothing is sent, and the visit counter is erased.',
            dnt: 'Your browser asks not to be tracked: nothing is sent.',
            local: 'Local copy: nothing is sent.',
            stop: 'Do not measure me',
            resume: 'Turn measurement back on',
        },
        console: {
            hello: 'Reading the source? Then we speak the same language.',
            body: 'This site is built with HTML, CSS and JavaScript, no framework, no dependency.\nThe code is public: https://github.com/MathisBernarde/portfolio',
            cta: 'Type hire() to write to me directly.',
            hint: 'And there are more secrets hidden on the site…',
            done: '→ Form opened and pre-filled. Talk soon.',
        },
    },
};

/* ==========================================================================
   PARCOURS — frise chronologique
   lane : edu (formation) | work (expérience) | proj (projets)
   from / to : années décimales (2025.5 = mi-2025) ; un seul point si `to` est absent
   project : id d'une fiche à ouvrir
   ========================================================================== */
const TODAY = 2026.94;

const TIMELINE = [
    { id: 'bac', lane: 'edu', from: 2021.68, to: 2024.5,
      fr: { title: 'Bac STI2D', place: 'Mention assez bien', when: '2021 – 2024',
            text: 'Baccalauréat technologique Sciences et Technologies de l\'Industrie et du Développement Durable : électronique, systèmes, premiers programmes.' },
      en: { title: 'STI2D Baccalaureate', place: 'With honours', when: '2021 – 2024',
            text: 'Technology baccalaureate in Industrial Sciences and Sustainable Development: electronics, systems, first programs.' } },

    { id: 'grtgaz', lane: 'work', from: 2023.45,
      fr: { title: 'GRTgaz — pôle cybersécurité', place: 'Courbevoie · stage de découverte (1 semaine)', when: '2023',
            text: 'Découverte de la cybersécurité, des systèmes et outils de sécurité ; sensibilisation aux bonnes pratiques, aux risques numériques et à la protection des données.' },
      en: { title: 'GRTgaz — cybersecurity team', place: 'Courbevoie · discovery internship (1 week)', when: '2023',
            text: 'Introduction to cybersecurity, security systems and tools; awareness of best practices, digital risks and data protection.' } },

    { id: 'esilv', lane: 'edu', from: 2024.68, to: 2027.5,
      fr: { title: 'Bachelor informatique et numérique — ESILV', place: 'La Défense · learning by doing', when: '2024 – 2027',
            text: 'Langages front-end et back-end, systèmes et réseaux, bases de données, systèmes d\'exploitation et sécurité, électronique, architecture des ordinateurs, développement mobile, robotique et gestion de projets (maison connectée, sites web, robot autonome).' },
      en: { title: 'Computer Science & Digital Bachelor — ESILV', place: 'La Défense · learning by doing', when: '2024 – 2027',
            text: 'Front-end and back-end languages, systems and networks, databases, operating systems and security, electronics, computer architecture, mobile development, robotics and project management (smart home, websites, autonomous robot).' } },

    { id: 'freelance', lane: 'work', from: 2024.05, to: 2026.6,
      fr: { title: 'Freelance', place: 'Développeur indépendant', when: '2024 – 2026',
            text: 'Sites web et bases de données (HTML, CSS, JavaScript, SQL, PHP), projets embarqués (Arduino, Python), extensions navigateur et bots de collecte de données. Autonomie et qualité des livrables.' },
      en: { title: 'Freelance', place: 'Independent developer', when: '2024 – 2026',
            text: 'Websites and databases (HTML, CSS, JavaScript, SQL, PHP), embedded projects (Arduino, Python), browser extensions and data-collection bots. Autonomy and quality of deliverables.' } },

    { id: 'mki', lane: 'work', from: 2025.35, to: 2025.55, project: 'park',
      fr: { title: 'MKI — stage lead dev', place: 'Pôle développement informatique · 2 mois', when: '2025',
            text: 'Lead développeur d\'un site web complet : base de données et API, comptes, carte, algorithme, emails automatiques, sauvegarde des préférences, cookies, front et back. Hébergement et maintenance des sites.' },
      en: { title: 'MKI — lead dev internship', place: 'Software development team · 2 months', when: '2025',
            text: 'Lead developer of a complete website: database and API, accounts, map, algorithm, automated emails, saved preferences, cookies, front and back end. Hosting and maintenance of the sites.' } },

    { id: 'latvia', lane: 'edu', from: 2025.68, to: 2026.5,
      fr: { title: 'Semestre en Lettonie', place: 'Un semestre d\'études + 3 mois de stage', when: '2025 – 2026',
            text: 'Un semestre d\'études à l\'étranger, suivi de trois mois de stage.' },
      en: { title: 'Semester in Latvia', place: 'One study semester + 3-month internship', when: '2025 – 2026',
            text: 'A study semester abroad, followed by a three-month internship.' } },

    { id: 'alt', lane: 'work', from: 2026.68, to: 2027.5,
      fr: { title: 'Alternance et spécialisation', place: 'ESILV', when: '2026 – 2027',
            text: 'Dernière année du Bachelor, en alternance, avec spécialisation.' },
      en: { title: 'Work-study and specialisation', place: 'ESILV', when: '2026 – 2027',
            text: 'Final year of the Bachelor, as a work-study programme, with a specialisation.' } },

    /* Projets (dates tirées des dépôts Git) */
    { id: 'p-resto', lane: 'proj', from: 2025.7, project: 'resto', fr: { title: 'Site restaurant', when: 'sept. 2025' }, en: { title: 'Restaurant website', when: 'Sept 2025' } },
    { id: 'p-conv', lane: 'proj', from: 2025.83, project: 'conv', fr: { title: 'Convertisor', when: 'oct. 2025' }, en: { title: 'Convertisor', when: 'Oct 2025' } },
    { id: 'p-httpd', lane: 'proj', from: 2025.84, project: 'httpd', fr: { title: 'bichttpd (C)', when: 'oct. 2025' }, en: { title: 'bichttpd (C)', when: 'Oct 2025' } },
    { id: 'p-qp', lane: 'proj', from: 2025.86, project: 'qp', fr: { title: 'QuickPaste', when: 'nov. 2025' }, en: { title: 'QuickPaste', when: 'Nov 2025' } },
    { id: 'p-recipes', lane: 'proj', from: 2025.88, project: 'recipes', fr: { title: 'Courses & Cuisine', when: 'nov. 2025' }, en: { title: 'Groceries & Cooking', when: 'Nov 2025' } },
    { id: 'p-todo', lane: 'proj', from: 2026.11, project: 'todo', fr: { title: 'To-Do List', when: 'févr. 2026' }, en: { title: 'To-Do List', when: 'Feb 2026' } },
    { id: 'p-job', lane: 'proj', from: 2026.3, project: 'job', fr: { title: 'JobTracker', when: 'avr. 2026' }, en: { title: 'JobTracker', when: 'Apr 2026' } },
    { id: 'p-agent', lane: 'proj', from: 2026.38, project: 'agent', fr: { title: 'Agent IA', when: 'mai 2026' }, en: { title: 'AI agent', when: 'May 2026' } },
    { id: 'p-gmap', lane: 'proj', from: 2026.44, project: 'gmap', fr: { title: 'GMapScraper', when: 'juin 2026' }, en: { title: 'GMapScraper', when: 'Jun 2026' } },
    { id: 'p-ai', lane: 'proj', from: 2026.57, project: 'ai', fr: { title: 'Atelier IA', when: 'juil. 2026' }, en: { title: 'AI workshop', when: 'Jul 2026' } },
    { id: 'p-saas', lane: 'proj', from: 2026.59, project: 'saas', fr: { title: 'Base SaaS', when: 'août 2026' }, en: { title: 'SaaS Starter', when: 'Aug 2026' } },
    { id: 'p-sasp', lane: 'proj', from: 2026.78, project: 'sasp', fr: { title: 'SASP en production', when: 'oct. 2026' }, en: { title: 'SASP goes live', when: 'Oct 2026' } },
    { id: 'p-adp', lane: 'proj', from: 2026.8, project: 'adp', fr: { title: 'ADP Assistant', when: 'oct. 2026' }, en: { title: 'ADP Assistant', when: 'Oct 2026' } },
    { id: 'p-hpb', lane: 'proj', from: 2026.84, project: 'hpb', fr: { title: 'HPB en production', when: 'nov. 2026' }, en: { title: 'HPB goes live', when: 'Nov 2026' } },
];
