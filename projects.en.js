/* ==========================================================================
   ENGLISH VERSION OF THE PROJECT DATA
   Each key is a project id from projects.js. Only translated fields are listed;
   everything else (id, cat, year, cover colours, stack, URLs) comes from projects.js.
   ========================================================================== */

const PROJECTS_EN = {
    todo: {
        status: { label: 'v2.5.2 · in production' },
        pitch: 'Tasks, notes and calendar in the browser and on iPhone, synced in real time and end-to-end encrypted.',
        tagline: 'A task manager that lives in the browser and on the iPhone, synced in real time and end-to-end encrypted: not even the host can read the data.',
        role: 'Design, full-stack development, security and deployment, solo',
        metrics: [
            { n: 'AES-256', l: 'end-to-end encryption, on the device' },
            { n: '0', l: 'bytes readable by the server, not even by me' },
            { n: '~170', l: 'automated tests that block any regression' },
            { n: '2-in-1', l: 'browser extension and iPhone app, one codebase' },
        ],
        need: 'Task managers on the market force a trade-off: a simple app locked to one device, or a synced service that stores your data in plain text on someone else\'s server. I wanted an instant tool, reachable from the browser toolbar and from my phone, without ever handing the content to a server able to read it.',
        delivered: 'An offline-first Chrome / Edge extension (Manifest V3) whose interface is automatically rebuilt into an installable iPhone app (PWA). Devices sync through a PHP API that I host and run myself, over a protocol designed to never lose a write and never expose a single piece of data.',
        value: [
            'Real privacy: neither the host nor an attacker with database access can read a single task.',
            'Zero friction: instant capture, works offline, live sync as soon as the connection is back.',
            'One codebase for two platforms: every improvement to the extension ships to the iPhone on the next deploy.',
            'Proven reliability: every bug and vulnerability found in audit is covered by a test that blocks regressions.',
        ],
        tech: [
            { t: 'Encryption & security', items: [
                'PBKDF2-SHA256 (600,000 iterations) derives 512 bits: an authentication key, sent then hashed server-side, and an encryption key that never leaves the device.',
                'Key wrapping (DEK / KEK): changing the password re-encrypts nothing; a printable recovery key restores access.',
                'AES-256-GCM on every task, folder and attachment (uploaded in 4 MB chunks bound to their index).',
                'Single-use invitation sign-up, revocable per-device tokens, rate-limited logins, a stable fake salt so account existence is never revealed.',
            ] },
            { t: 'Synchronisation', items: [
                'Per-field hybrid logical clocks (HLC): the latest edit of each field wins, even if a device clock goes backwards.',
                'Optimistic concurrency by revision number: a conflicting write is rejected, merged on the device and resent. Nothing is lost.',
                'Tombstones to propagate deletions, long polling (25 s) for near real-time updates.',
            ] },
            { t: 'Platforms', items: [
                'MV3 extension: service worker, alarms, notifications, context menu, offscreen document for alarm sounds.',
                'iPhone PWA: a compatibility layer replacing chrome.* APIs (IndexedDB, messaging, alarms), offline Service Worker, Web Push notifications (VAPID).',
                'Notes locked with Face ID / Windows Hello through WebAuthn and the PRF extension; Markdown sanitised with DOMPurify.',
                'Calendar interoperability: iCalendar (.ics) import / export with Apple Calendar, Outlook and Google.',
            ] },
            { t: 'Quality & deployment', items: [
                '~170 Playwright tests: unit (crypto, recurrence, CSV, ICS, sync), end-to-end and security.',
                'Every test starts a clean Chromium with a copy of the extension: real data is never touched.',
                'Docker environment (PHP 8.3 + MariaDB) matching production, scripted deployment to my Linux server, automatic HTTPS.',
            ] },
        ],
        links: ['Extension source code (public version)'],
    },

    hpb: {
        name: 'HPB — Intranet',
        status: { label: 'In production' },
        pitch: 'Operations intranet for an organisation (GTA RP community), wired to its Discord server in real time through a bot. Framework-free PHP, ~23,000 lines.',
        tagline: 'A complete operations platform for an organisation: members, hierarchy, stock, logistics, map and votes, wired in real time to its Discord server.',
        role: 'Specification, architecture, full-stack development, bot and deployment, solo',
        metrics: [
            { n: '48 h', l: 'from specification to production' },
            { n: '~23,000', l: 'lines of code, written and shipped solo' },
            { n: '0', l: 'framework: the whole foundation is custom' },
            { n: '⇄', l: 'website and Discord synced in real time' },
        ],
        need: 'The group ran everything (recruiting, ranks, inventory, vehicles, relations with other organisations) across Discord channels and spreadsheets. The result: no traceability, unclear permissions, and a Discord hierarchy disconnected from everything else.',
        delivered: 'A bespoke intranet in framework-free PHP 8.5, fully navigable without page reloads, paired with a Python Discord bot. The website is the single source of truth: it decides, enforces permissions and writes the messages; the bot only publishes them and reports interactions back, through an internal key-protected API. It never touches the database.',
        value: [
            'One source of truth: members, ranks and activity aligned between the website and Discord, both ways.',
            'Faster decisions: a stock movement is approved in one click, on the website or straight from Discord.',
            'Full traceability: every significant action is logged with its author, and nothing is lost thanks to the recycle bin.',
            'Instant adoption: sign in with the existing Discord account, no extra credentials to remember.',
        ],
        tech: [
            { t: 'Architecture', items: [
                'Custom MVC (router, controllers, models, views): 131 PHP files, zero server-side dependencies.',
                'Reload-free navigation using HTML fragments, with separate caching for pages and fragments (Vary).',
                'Outbox event queue: the website writes, the bot publishes. The two are fully decoupled.',
                'Versioned SQL migrations, applied once and in order.',
            ] },
            { t: 'Permissions & data', items: [
                '26 permissions combined with a hierarchy rule: you can only act on accounts ranked below you, and never grant a rank above your own.',
                'Interactive map (Leaflet) filtered by role inside the SQL query: restricted items are never sent to another role\'s browser.',
                'Anonymous votes by design: no database row links a member to their choice, and the choice never enters the log.',
                'Recycle bin with 7-day restore, then anonymised deletion that preserves history.',
            ] },
            { t: 'Security', items: [
                'Strict CSP with no inline scripts or styles; client-side rendering through textContent against XSS.',
                'CSRF checked by the router plus Origin / Sec-Fetch-Site header checks on every write.',
                'Writes conditioned on the expected state: a double click or two managers can never process the same action twice.',
                'Files stored outside the web root under random names, type read from content; PHP 8.5.12 minimum enforced against the PHP2Shell vulnerability.',
            ] },
            { t: 'Bot & operations', items: [
                'Python bot (discord.py) running as a systemd service under a dedicated account, configuration kept out of the repository.',
                'Two-way rank sync, approval and vote buttons, messages rewritten when their state changes.',
                'Bot unit tests, schema tests inside rolled-back transactions, multi-account E2E runs in Chrome; every route must declare its access guard or the tests fail.',
                'Deployed on PHP-FPM 8.5, isolated from the other sites on the server, with nightly backups.',
            ] },
        ],
    },

    sasp: {
        name: 'SASP — Intranet',
        status: { label: 'In production' },
        cover: { sig: 'ROLES + AUDIT' },
        pitch: 'Internal knowledge base for an organisation (GTA RP community): procedures, onboarding, permissions and audit log.',
        tagline: 'An organisation\'s internal knowledge base: procedures, reference texts and onboarding, with enterprise-grade access control.',
        role: 'Complete rebuild, full-stack development and hosting, solo',
        metrics: [
            { n: '3 days', l: 'to turn a local tool into an online intranet' },
            { n: '356', l: 'reference sheets, centralised and kept up to date' },
            { n: '100%', l: 'of changes tracked, with before / after' },
        ],
        need: 'Procedures, radio codes and reference texts were scattered between an external wiki and verbal instructions. Newcomers had no onboarding path, and managers had no visibility on who could access what.',
        delivered: 'I turned an old account-less local tool into a hosted web application (PHP + MariaDB): a searchable, printable knowledge base, a training mode, an onboarding path with mentoring, and a complete admin console (accounts, audit log, statistics, maintenance).',
        value: [
            'One reliable place for all documentation, kept up to date automatically from the official source.',
            'Structured onboarding: an assigned mentor, training progress by topic, validated promotion.',
            'Controlled access: a revoked account is signed out within seconds, without waiting for a page reload.',
            'Clear governance: every change is recorded with its before and after state.',
        ],
        tech: [
            { t: 'Access control', items: [
                '3 roles (agent, admin, maintenance) and stackable functions (newcomer, mentor), with an approval workflow.',
                'The account is re-read on every request and each page pings the server every 6 s: revocation, suspension or role changes apply immediately.',
                'Lockout after 5 failures for 15 minutes, single-use temporary passwords.',
                '"View as" any account for admins, read-only and logged.',
            ] },
            { t: 'Data & monitoring', items: [
                'Automatic monitoring of the source wiki every 6 h (Python tools): article-by-article diffs, human review before anything is merged.',
                'Renumbering detection: cross-references follow the new article, and inconsistencies stay listed until fixed.',
                'Online corrections stored separately: the original source is never overwritten.',
                'Configurable retention periods and nightly clean-up: only what is useful is kept.',
            ] },
            { t: 'Interface', items: [
                'AJAX forms that still work without JavaScript (progressive enhancement).',
                'Search, favourites, printable sheets, training with per-topic statistics.',
                'Lucide icons extracted on demand: no unnecessary front-end dependency.',
            ] },
            { t: 'Operations', items: [
                'Re-runnable install script: Apache, HTTPS (Let\'s Encrypt), firewall, fail2ban, scheduled jobs.',
                'One-command updates that never touch live data or accounts.',
                'Foundation (router, security, sessions) taken from my SaaS Starter.',
            ] },
        ],
    },

    saas: {
        name: 'SaaS Starter',
        status: { label: 'Reused foundation' },
        pitch: 'My dependency-free PHP SaaS foundation, and the complete restaurant application built on top of it.',
        tagline: 'A dependency-free PHP SaaS starter, and a complete restaurant application built on it: from online ordering to the kitchen screen.',
        role: 'Architecture, full-stack development and documentation',
        metrics: [
            { n: '6 days', l: 'for the foundation and a complete restaurant app' },
            { n: '2', l: 'production intranets powered by this foundation' },
            { n: '0', l: 'dependencies: runs on any host' },
        ],
        need: 'Every new PHP project started from scratch: router, sessions, CSRF protection, accounts, UI components. Heavy frameworks, meanwhile, struggle on shared hosting and impose their own complexity.',
        delivered: 'A documented, audited MVC foundation that deploys anywhere, then a complete restaurant application to battle-test it: storefront, online ordering, back office, kitchen, bookings and analytics.',
        value: [
            'Faster time to market: a new project starts with authentication, security and a design system ready to go.',
            'Low hosting costs: no dependencies, shared-hosting compatible.',
            'A complete business product for a restaurant: orders, dining room, kitchen and loyalty in one place.',
            'A proven foundation: its core now runs two intranets in production.',
        ],
        tech: [
            { t: 'Foundation', items: [
                'Front controller, router, Controller / Model base classes, PDO singleton for database access.',
                '.env configuration and production mode (hidden errors, logs, secure cookies).',
                'Design system of 30 components (cards, charts, tables, alerts…) on Tabler UI.',
                'Step-by-step "add a feature" guide and a technical audit report.',
            ] },
            { t: 'Security', items: [
                'Systematic output escaping (e() helper) and a CSRF token checked by the router on every POST.',
                'PDO prepared statements only.',
                'Business code outside the web root: only /public is exposed.',
            ] },
            { t: 'Restaurant application', items: [
                'Online ordering with product options and a checkout supporting several fulfilment modes.',
                'Kitchen screen, bookings and a floor-plan editor with table assignment.',
                'Promo codes, loyalty cards, customer reviews, printable invoices.',
                'In-house analytics engine and reports (Chart.js), GDPR consent tracking, audit log.',
            ] },
        ],
    },

    park: {
        name: 'Parking portal — MKI',
        status: { label: 'Internship · lead dev' },
        pitch: 'Internship at MKI as lead developer: a platform to sell parking spaces, from the database to deployment.',
        tagline: 'A platform to market parking spaces: catalogue, valuation, developer area and automated stock import.',
        role: 'Lead developer during my internship at MKI (software development team, 2 months): front end, back end, database, hosting and maintenance',
        metrics: [
            { n: 'Lead dev', l: 'as an intern at MKI, from database to deployment' },
            { n: '1 CSV', l: 'is enough to publish an entire stock of lots' },
            { n: '0', l: 'manual re-entry: the import cleans everything' },
        ],
        need: 'Lots for sale arrive as heterogeneous CSV files. They had to be published cleanly, buyers needed to be able to picture themselves, and property developers needed their own area.',
        delivered: 'A framework-free PHP MVC portal, delivered as lead developer during my internship: lot and car-park catalogue, detailed pages, valuation, favourites, developer area, accounts, automated emails, and an import pipeline that cleans the CSV files before loading them into the database. I also handled hosting and maintenance.',
        value: [
            'Stock goes live without re-typing: one file is enough.',
            'A complete buyer journey: search, detail page, valuation, favourites, contact.',
            'Continuous delivery: every commit on the target branch is deployed automatically.',
        ],
        tech: [
            { t: 'Data', items: [
                'CSV import pipeline in dedicated classes: open, filter, normalise lot type and floor, insert into the database.',
                'Object-oriented PHP, custom autoloader and router.',
            ] },
            { t: 'Security', items: [
                'Hardened sessions: HttpOnly, Secure and SameSite=Lax cookies.',
            ] },
            { t: 'Integrations & deployment', items: [
                'Contact form with transactional email (Mandrill) and send logging.',
                'Bitbucket pipeline (git-ftp): automatic deployment to the server on every commit.',
            ] },
            { t: 'Interface', items: [
                'One journey per profile (lots, car park, valuation, favourites, account, developer), dedicated 404 / 500 pages.',
            ] },
        ],
    },

    adp: {
        status: { label: 'Personal use · v1.3' },
        pitch: 'Time-tracking assistant for the MonADP HR portal: leaving time, overtime, anomalies and reminders, right down to the iPhone.',
        tagline: 'A time-tracking assistant that turns raw hours into decisions: when to leave, where overtime stands, and a reminder at the right moment, even on the iPhone.',
        role: 'Design, development and testing, solo',
        metrics: [
            { n: '100+', l: 'automated tests (74 unit, 28 end-to-end)' },
            { n: '0', l: 'possible writes to the HR portal: read-only by design' },
            { n: 'PC + iPhone', l: 'reminders delivered even while the PC sleeps' },
        ],
        need: 'The HR portal shows clock-ins, but computes neither the leaving time, nor the gap to targets, nor anomalies. Those calculations had to be redone by hand every day, and you still had to remember to clock in.',
        delivered: 'An extension (and its userscript version) that reads the data the portal already loads and adds what is missing: leaving time, overtime targets, statistics, anomaly detection, reminders on PC and phone. All without ever changing anything on the HR side.',
        value: [
            'No more manual maths: leaving time and balance are shown live.',
            'Fewer missed clock-ins thanks to reminders delivered even when the PC is asleep.',
            'Safe by design: the tool is technically unable to modify anything in the portal.',
        ],
        tech: [
            { t: 'Security', items: [
                'Guaranteed read-only: GET method hard-coded and an allow-list of 5 endpoints.',
                'No credentials or tokens stored: reuses the open session, employee ID detected automatically.',
                'CSP limited to two domains: zero libraries, zero CDN, zero telemetry.',
            ] },
            { t: 'Features', items: [
                'Six-tab panel: Today, Targets, Anomalies, Stats, Settings, Diagnostics.',
                '"What if I leave at…" simulator, handling of absences and schedule exceptions.',
                'Leaving times rounded up to the minute, like the source system.',
            ] },
            { t: 'Multi-device reminders', items: [
                'Central scheduler in the service worker, recalculated every minute.',
                'iPhone notifications through ntfy, with a server-side backup copy scheduled in case the PC is asleep.',
                'Configurable send conditions (PC locked, idle for X minutes) and a daily message cap.',
            ] },
            { t: 'Quality', items: [
                '74 unit tests (reference values, data structures, reminders, templates).',
                '28 E2E checks in Chromium against a simulated portal, expired session included.',
            ] },
        ],
    },

    fin: {
        status: { label: 'In progress' },
        pitch: 'Personal finance dashboard connected to banks: categorised transactions, detected subscriptions, spending on a map.',
        tagline: 'A finance dashboard that fills itself: connected bank accounts, categorised transactions, detected subscriptions, spending on a map.',
        role: 'Design and full-stack development (in progress)',
        metrics: [
            { n: '0', l: 'manual entry: the bank fills everything in' },
            { n: 'Auto', l: 'categorisation and subscription detection' },
        ],
        need: 'Budgeting apps are paid, opaque about how they use banking data, or force you to type everything in by hand.',
        delivered: 'A React + TypeScript application backed by Supabase and connected to banks through the Powens aggregator (open banking). Sensitive logic runs in server-side Edge Functions: the browser never sees API secrets.',
        value: [
            'Zero data entry: accounts and transactions arrive automatically.',
            'Instant overview: total balance, monthly spending, top category.',
            'Subscriptions are spotted automatically, so you can cancel what you no longer use.',
            'A geographic view of your spending, on a map.',
        ],
        tech: [
            { t: 'Back end', items: [
                'powens-token Edge Function: exchanges the authorisation code for a token, imports accounts automatically.',
                'powens-webhook Edge Function: receives new transactions pushed by the bank.',
                'Rule-based merchant categorisation and detection of recurring direct debits.',
                'Versioned PostgreSQL schema, secrets only in server-side environment variables.',
            ] },
            { t: 'Front end', items: [
                'React 19, TypeScript, React Router, authentication and data contexts.',
                'Spending map (React Leaflet / OpenStreetMap), geolocation and reverse geocoding (Nominatim).',
                'Demo mode simulating the whole banking flow.',
            ] },
        ],
    },

    recipes: {
        name: 'Groceries & Cooking',
        status: { label: 'Team project' },
        pitch: 'Grocery-list and recipe app built by a team of three. My part: the Recipes module and the React front-end structure.',
        tagline: 'A grocery and cooking app built by three developers, with real ownership boundaries, like a product team.',
        role: 'Developer of the Recipes module and the React front-end structure, team of 3',
        metrics: [
            { n: '3 devs', l: 'one product, modules split like a product team' },
            { n: '1', l: 'Docker command to run front end, API and database' },
        ],
        need: 'Ship a complete full-stack JavaScript application as a team of three, with an API, a database and an interface, without stepping on each other\'s toes.',
        delivered: 'A Node.js / Express API with Sequelize and PostgreSQL, a React + Vite interface, all containerised with Docker Compose. I owned recipes end to end and co-built the front-end structure.',
        value: [
            'A complete user journey: grocery lists, recipes, ingredients and categories.',
            'A reproducible setup: anyone can run the app with Docker, nothing to install.',
            'Real collaboration experience: module ownership and continuous integration of contributions on Git.',
        ],
        tech: [
            { t: 'My part', items: [
                'Recipe pages (title, steps, description) and their link to users.',
                'Visibility management: private or public recipes.',
                'React front-end structure (Vite), shared with a teammate.',
            ] },
            { t: 'Project architecture', items: [
                'Node.js / Express REST API, Sequelize ORM, PostgreSQL.',
                'JWT authentication, database migrations.',
                'Docker Compose: front end, back end and database started together.',
            ] },
        ],
        links: ['Source code'],
    },

    gmap: {
        status: { label: 'Desktop tool · V10' },
        pitch: 'Prospecting tool: finds businesses without a website, then analyses them on a map and in statistics.',
        tagline: 'A prospecting tool that automatically finds businesses without a website and plots them on a map: a qualified lead list in a few clicks.',
        role: 'Design and development, solo',
        metrics: [
            { n: '100%', l: 'of the leads found have no website: potential clients' },
            { n: 'V10', l: 'ten versions iterated on real use' },
        ],
        need: 'Finding businesses without a website (so, potential clients for a developer) takes hours of manual searching, listing after listing.',
        delivered: 'A Python desktop application that drives a browser, scans results by business type, isolates those without a website and presents everything in a dashboard: statistics, interactive map and search.',
        value: [
            'A qualified lead list generated automatically.',
            'Time saved is measured and shown by the application.',
            'Precise targeting: the most promising districts and categories are highlighted.',
        ],
        tech: [
            { t: 'Collection', items: [
                'Asynchronous Playwright (asyncio), several instances in parallel.',
                'Configurable sweep by business type and depth, with a continuous mode.',
                'With / without website sorting, CSV and JSON export.',
            ] },
            { t: 'Dashboard', items: [
                'CustomTkinter interface: animated counters, scans per hour, peak hour, conversion rate, time saved.',
                'Leaflet map with marker clustering and with / without website filters.',
                'Fuzzy search by name or phone number, system notifications.',
            ] },
        ],
        links: ['Source code'],
    },

    job: {
        pitch: 'A job-application CRM in the browser: it recognises the job post you are reading and tracks every application until the answer.',
        tagline: 'A job-application CRM in the browser: it recognises the job post you are reading, pre-fills it, and tracks every application until the answer.',
        role: 'Design and development, solo',
        metrics: [
            { n: '1 click', l: 'to save an application, no copy-paste' },
            { n: '9', l: 'job sites recognised automatically' },
        ],
        need: 'Tracking dozens of applications in a spreadsheet means copying the company, the role and the link of every job post by hand, and eventually forgetting who to follow up with.',
        delivered: 'An extension that detects a job post on the main job sites, pre-fills the application, then tracks it in a visual pipeline, with search and export. All data stays in the browser.',
        value: [
            'An application saved in one click, no copy-paste.',
            'Clear tracking: sent, in progress, interview, follow-up, accepted, rejected.',
            'Data exportable at any time to Excel, CSV or JSON.',
        ],
        tech: [
            { t: 'Detection', items: [
                'Content script recognising LinkedIn, Indeed and Welcome to the Jungle through DOM selectors, and 6 more sites through keywords.',
                'Automatic extraction of the company and the job title.',
            ] },
            { t: 'Application', items: [
                '6 application statuses, follow-ups, dark theme.',
                'Fuzzy search (Fuse.js) across all applications.',
                'CSV, JSON and Excel export (SheetJS), browser local storage.',
            ] },
        ],
        links: ['Source code'],
    },

    srv: {
        name: 'Self-hosted server',
        status: { label: 'In production' },
        pitch: 'The Linux infrastructure running three production applications: SASP, HPB and my to-do list API. Run solo.',
        tagline: 'The infrastructure hosting my production applications: a secured Linux machine, run end to end, for €0 a month.',
        role: 'Installation, hardening, deployment and operations, solo',
        metrics: [
            { n: '€0', l: 'per month for 3 production applications' },
            { n: '3 / 65,535', l: 'ports open to the Internet, not one more' },
            { n: '~700', l: 'automated attempts to land the machine' },
        ],
        need: 'Host several real applications with no budget, without depending on a platform that imposes its limits, and without compromising on security.',
        delivered: 'An Ubuntu virtual machine on Oracle Cloud\'s free tier, which I obtained, configured and hardened myself. SASP, HPB and my to-do list sync API run on it, each isolated from the others.',
        value: [
            'Three applications online, with HTTPS, at zero hosting cost.',
            'A minimal attack surface and security patches applied automatically.',
            'Reproducible deployments: one script restores any site in a single command.',
        ],
        tech: [
            { t: 'Security', items: [
                'Key-only SSH, passwords disabled, fail2ban on SSH.',
                'iptables firewall: only ports 22, 80 and 443 are open.',
                'Apache without version signature, database reachable from localhost only.',
                'Automatic security updates (unattended-upgrades).',
            ] },
            { t: 'Isolation', items: [
                'One vhost, one database, one SQL user and one system account per application.',
                'Dedicated PHP-FPM 8.5 for HPB, PHP 8.3 for the others, with no interference.',
                'Minimal file permissions, secrets (.env) readable by the relevant service only.',
            ] },
            { t: 'Operations', items: [
                'Let\'s Encrypt HTTPS certificates renewed automatically.',
                'Per-application scheduled jobs and separate logs.',
                'Nightly backups (database + files) kept for 14 days and pulled to my PC every day.',
            ] },
            { t: 'Automation', items: [
                'Re-runnable install and update scripts.',
                'With the Paris region full, the machine was obtained by a script that retried the creation about 700 times.',
            ] },
        ],
    },

    httpd: {
        status: { label: 'Done' },
        pitch: 'An HTTP and HTTPS web server written in C, from raw sockets to TLS encryption with OpenSSL.',
        tagline: 'An HTTP and HTTPS web server written in C, from sockets to TLS, to understand what really happens under Apache and Nginx.',
        role: 'Development, solo',
        metrics: [
            { n: '644', l: 'lines of C, from sockets to TLS' },
            { n: 'HTTPS', l: 'native encryption through OpenSSL' },
        ],
        need: 'Using Apache every day without knowing what it really does: accept a connection, read a request, encrypt an exchange.',
        delivered: 'A complete web server in C that serves static files over HTTP or HTTPS, with logging, a debug mode and an install script that sets it up like a real system service.',
        value: [
            'A hands-on understanding of networking and TLS, reinvested in running my production server.',
            'Commented, educational code, readable by someone new to the subject.',
        ],
        tech: [
            { t: 'Networking', items: [
                'POSIX sockets, one process per client (fork), children reaped without zombies.',
                'Clean shutdown on Ctrl+C and SIGPIPE handling.',
            ] },
            { t: 'TLS', items: [
                'OpenSSL: shared context, per-connection handshake and encrypted exchanges.',
                'The same request logic over HTTP and HTTPS thanks to reads / writes abstracted behind function pointers.',
            ] },
            { t: 'Service', items: [
                'Static files, timestamped log, debug mode.',
                'Install script compiling in strict mode and creating a service tree (usr/sbin, etc, var/log, srv/http).',
            ] },
        ],
        links: ['Source code'],
    },

    ai: {
        name: 'AI workshop',
        status: { label: 'In daily use' },
        pitch: 'Using an AI takes a few clicks. What matters is the infrastructure around it: custom skills, a guard on every command, a config that installs itself, and agents that drive my iPhone.',
        tagline: 'An agentic development environment built around Claude Code: the AI works inside a framework I designed, with rules, tools and guardrails, all the way to my iPhone.',
        role: 'Design, scripting, configuration and integration, solo',
        metrics: [
            { n: '18', l: 'custom-written AI skills (audit, security, infra…)' },
            { n: '0', l: 'commands outside the project run without my approval' },
            { n: 'USB', l: 'the agent drives my iPhone and builds my automations' },
            { n: '1', l: 'folder to open to reinstall everything on a new PC' },
        ],
        need: 'A "bare" coding assistant starts from scratch in every conversation, asks for confirmation on every command, knows neither my servers nor my conventions, and stops at the edge of the computer screen. That lost time is paid on every project.',
        delivered: 'A complete, versioned environment around the agent: skills encoding my methods (audit, security, databases, deployment), living documentation of my infrastructure, a guard filtering every command, a configuration that reinstalls itself, and a USB bridge giving the agent control of my iPhone. Several sessions share the work inside it.',
        value: [
            'Projects shipped much faster: HPB went from specification to production in 48 hours.',
            'A supervised AI: it acts freely within the project, but nothing sensitive happens without approval.',
            'The same environment on every machine, by opening a single folder.',
            'Automation leaves the computer: the agent sets up my iPhone Shortcuts and automations itself.',
        ],
        tech: [
            { t: 'Custom skills', items: [
                '18 in-house skills: backend and APIs, databases, DevOps, offensive security, QA, performance, SEO, final audit and remediation, debugging…',
                'A "server" skill documenting my whole infrastructure (network, firewall, Apache, databases, backups, procedures) so the agent operates without guessing: it only states what it has verified and never displays a secret.',
                'Enforced methods: evidence required, verified fact vs hypothesis, confirmation before any irreversible action.',
            ] },
            { t: 'Guardrail & configuration', items: [
                'PreToolUse hook (Node.js) analysing every shell command: anything staying inside the project goes through, any write outside the scope or system-level action (sudo, global install, registry) requires approval.',
                'Portable configuration versioned in a repository: opening the folder is enough for the agent to install skills, hook, settings and mods, merging without overwriting anything.',
                'Clean permissions: generic rules only, no forgotten one-off approvals.',
            ] },
            { t: 'Agents on the iPhone', items: [
                'USB bridge between the agent and the iPhone (open-source Sidetap, go-ios tunnel and WebDriverAgent) installed and configured on Windows.',
                'The agent reads the screen, navigates and builds iOS Shortcuts and automations itself: real alarms in the Clock app and a calendar for my to-do list.',
                'Multi-session coordination: the session developing the to-do list delegates iPhone tasks to the session connected to the phone.',
            ] },
            { t: 'Tooling', items: [
                'Custom UI mod (TypeScript, tested): a band showing usage limits, tokens and duration, with a single read shared across all sessions and progressive back-off under load.',
                'Connections to GitHub, to my server over SSH (read first) and to my tools, so the agent works on the real context.',
            ] },
        ],
    },

    agent: {
        status: { label: 'Done' },
        pitch: 'AI agent that reads messy financial documents, delegates calculations to tools and converts everything to euros.',
        tagline: 'A reliable AI agent for financial data: the model reasons, but calculations and conversions are handed to verifiable code.',
        role: 'Design and development, solo',
        metrics: [
            { n: '100%', l: 'of calculations done by verifiable code, not by the model' },
            { n: '0', l: 'eval(): safe execution through the syntax tree' },
        ],
        need: 'A language model reads documents very well, but calculates poorly and happily invents exchange rates. You cannot trust it with financial figures as is.',
        delivered: 'A Python agent built on the ReAct architecture: it reasons, requests a tool in JSON, observes the result, and repeats until it reaches the answer. Calculations and conversions go through tools written in code, tested and safe.',
        value: [
            'Correct figures, because no calculation is left to the model.',
            'Poorly structured documents used without manual preparation.',
            'An extensible architecture: adding a tool does not touch the agent.',
        ],
        tech: [
            { t: 'Agent', items: [
                'ReAct loop (thought, action, observation), actions expressed in JSON for deterministic triggering.',
                'Tool registry injected at start-up: testable and easy to mock.',
                'Python 3.10+ pattern matching (match / case) on agent states.',
            ] },
            { t: 'Tools & data', items: [
                'Safe calculator using Python\'s syntax tree (ast), without eval().',
                'Currency normalisation to EUR (rate source with a mocked fallback).',
                'Tolerant ingestion: rough CSV, key-value or free text converted to JSON, without losing a fragment.',
            ] },
            { t: 'Quality', items: [
                'Common abstract base class for tools, unit tests for the agent and the tools, design journal.',
            ] },
        ],
        links: ['Source code'],
    },

    qp: {
        pitch: 'A library of reusable snippets, pasted in one click into any field on the web.',
        tagline: 'A library of reusable snippets pasted in one click into any field on the web: emails, canned replies, code snippets.',
        role: 'Design and development, solo',
        metrics: [
            { n: '1 click', l: 'to paste a snippet into any field on the web' },
            { n: '3', l: 'permissions only: the active tab, on demand' },
        ],
        need: 'Retyping or hunting for the same messages, canned replies and code snippets wastes a surprising amount of time over a day.',
        delivered: 'An extension that stores, organises and injects snippets straight into the active field of any page, with a dedicated editor and import / export to move between machines.',
        value: [
            'Minutes saved every day on repetitive replies.',
            'A library you can carry from one computer to another.',
            'Minimal permissions: the extension only acts on the active tab, on demand.',
        ],
        tech: [
            { t: 'Injection', items: [
                'chrome.scripting.executeScript on the active tab: detection of input, textarea and contentEditable fields.',
                'Insertion at the caret, then an input event fired so websites and frameworks detect the change.',
            ] },
            { t: 'Organisation', items: [
                'Instant search, automatic sorting, dedicated editor and options page.',
                'JSON import / export, local storage, interface in French and English.',
            ] },
        ],
        links: ['Source code'],
    },

    conv: {
        pitch: 'Instant unit converter in the browser toolbar, 100% offline.',
        tagline: 'An instant unit converter, available from the browser toolbar and 100% offline.',
        role: 'Design and development, solo',
        metrics: [
            { n: '100%', l: 'offline: nothing leaves the browser' },
            { n: '5', l: 'physical quantities converted as you type' },
        ],
        need: 'Converting a unit meant opening a tab, searching, and losing track of what you were doing.',
        delivered: 'A lightweight extension that converts length, mass, volume, temperature and speed as you type, with no server at all.',
        value: [
            'An instant answer without leaving the current page.',
            'No data sent anywhere: everything is computed locally.',
        ],
        tech: [
            { t: 'Application', items: [
                'Live calculation as you type, affine conversions for temperature.',
                'Saved preferences, dedicated options page.',
                'A single permission (storage) and an interface in French and English.',
            ] },
        ],
        links: ['Source code'],
    },

    resto: {
        name: 'Restaurant website',
        status: { label: 'Done' },
        pitch: 'Object-oriented PHP restaurant website, MVC architecture written without a framework.',
        tagline: 'An object-oriented PHP restaurant website, built without a framework to master every layer of a web application.',
        role: 'Design and development',
        metrics: [
            { n: '0', l: 'framework: custom-built router and MVC' },
            { n: '1 CSV', l: 'to update the whole menu' },
        ],
        need: 'Understand what a framework brings by rewriting it yourself, on a concrete case: a restaurant\'s storefront and management.',
        delivered: 'A complete MVC application: storefront, menus, restaurants, accounts, dashboard and menu import from a CSV file. This architecture later became the base of the MKI parking portal.',
        value: [
            'Easier menu management: one CSV file updates all the menus.',
            'Secure foundations from the very first version.',
        ],
        tech: [
            { t: 'Architecture', items: [
                'Front controller, router, controllers, partial views, business classes and autoloader.',
            ] },
            { t: 'Security', items: [
                'Hashed passwords (password_hash / password_verify), CSRF tokens, PDO prepared statements.',
                'Systematic output escaping, HttpOnly / Secure / SameSite sessions.',
            ] },
        ],
    },

    folio: {
        name: 'This portfolio',
        status: { label: 'Live' },
        pitch: 'HTML, CSS and JavaScript, no framework, no template. The encryption demo at the top of the page is real.',
        tagline: 'A portfolio that demonstrates instead of claiming, with no framework and no template.',
        role: 'Art direction, design and development',
        metrics: [
            { n: '0', l: 'framework, template or JS library' },
            { n: 'AES-256', l: 'real encryption running at the top of the page' },
            { n: 'FR ⇄ EN', l: 'language switch in a tsunami' },
        ],
        need: 'A portfolio that looks like every other one says nothing about the person who built it.',
        delivered: 'A page that shows instead of telling: a real encryption demo, animated architecture diagrams, detailed project sheets and a matrix linking every skill to the project that proves it.',
        value: [
            'A recruiter sees the evidence within seconds, then can dig into each project.',
            'Adding a project means adding one object to a file.',
        ],
        tech: [
            { t: 'Front end', items: [
                'Web Crypto encryption (PBKDF2 + AES-GCM) running live in the browser.',
                'Variable typography (width and weight axes) reacting to the cursor.',
                'Language switch rendered in WebGL: a wave swallows the page and reveals the translation behind it.',
                'Sheets in a native dialog element, page scrolling locked while reading; reduced-motion preference respected.',
            ] },
        ],
        links: ['Source code'],
    },
};

const CATS_EN = { ext: 'Extension', web: 'Website · SaaS', tool: 'Tool · AI', infra: 'Infra · Systems' };

const MORE_EN = [
    'Flask grocery lists with a Windows 98 interface: bcrypt, lockout after 5 failures, per-resource access control.',
    'Testing exercise: unit and integration tests with pytest, continuous integration on GitHub.',
    'Recipe calculator for Zelda: Breath of the Wild, with its own cooking engine.',
];
const MORE_NAMES_EN = ['Shopping List 98', 'Quick-Calc', 'Hyrule WIKI'];

const SKILLS_EN = [
    'PHP', 'SQL (MariaDB, MySQL, PostgreSQL)', 'JavaScript (no framework)', 'HTML / CSS', 'React', 'TypeScript', 'Node.js, Express',
    'Python', 'C, sockets, TLS', 'API design', 'Roles, permissions & audit log', 'Application security', 'Cryptography (Web Crypto, TLS)',
    'Browser extensions (MV3)', 'PWA, Service Workers, Web Push', 'Discord bots & API', 'AI: agents, tooling, guardrails', 'iOS automation (Shortcuts)', 'Supabase, Edge Functions',
    'Automated testing (unit, E2E)', 'Browser automation (Playwright)', 'Linux, Apache, server administration', 'Deployment & CI/CD', 'Docker',
    'Team work on Git', 'Internationalisation (FR / EN)',
];
