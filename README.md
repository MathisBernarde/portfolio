# Portfolio — Mathis Bernardé

Portfolio de développeur full-stack en HTML, CSS et JavaScript, **sans framework, sans template et sans dépendance JavaScript**.
*Full-stack developer portfolio, no framework, no template. Available in French and English.*

## Ce qu'il montre

- **Une démo de chiffrement réelle** en haut de page : PBKDF2 (600 000 itérations) et AES-256-GCM exécutés dans le navigateur avec Web Crypto, comme dans la synchro de ma to-do list.
- **18 projets** avec une fiche complète : besoin, livraison, bénéfices, détail technique, chiffres clés et emplacement vidéo.
- **Deux projets phares** racontés en détail : la to-do list chiffrée de bout en bout et l'intranet HPB relié à Discord.
- **Une matrice compétences × projets** : chaque compétence est reliée au projet qui la prouve.
- **Une frise « Parcours »** : formation, expériences et projets sur une même ligne du temps.
- **Une bascule FR ⇄ EN en tsunami** : une vague WebGL avale la page et révèle la traduction derrière elle.

## Structure

```
index.html          Page unique (le français est écrit dans le HTML)
style.css           Styles
app.js              Interactions, rendu des projets, frise, formulaire
projects.js         Données des projets (français) + matrice des compétences
projects.en.js      Traduction anglaise des projets
i18n.js             Textes de l'interface en anglais, textes générés, frise Parcours
tsunami.js          Animation de changement de langue (WebGL, avec repli 2D)
gravity.js          Easter egg du code Konami : moteur physique sur mesure
assets/img/         Photo, favicons
assets/fonts/       Polices hébergées (Archivo, Geist, Geist Mono : SIL OFL 1.1)
assets/videos/      Vidéos de présentation des projets
docs/VIDEOS.md      Guide : quoi filmer, comment, et comment brancher une vidéo
docs/TRACKING.md    Audit de la mesure d'audience (sans bandeau de cookies)
docs/TRACKING-FAISABILITE.md  Faisabilité de la mesure faite main (base, fonctions, plan)
docs/STATS.md       Mode d'emploi des statistiques (liens de candidature, tableau de bord)
stats.js            Mesure d'audience côté site (sans cookie)
server/             Collecte, liens courts, tableau de bord /stats, installation serveur
```

## Lancer en local

Le site est statique : ouvrir `index.html` dans le navigateur suffit. Pour être au plus près de la mise en ligne (et pour l'envoi du formulaire), le plus simple reste un petit serveur :

```bash
python -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Ajouter un projet

1. Ajouter un objet dans `PROJECTS` (`projects.js`). Le commentaire en tête du fichier décrit chaque champ.
2. Ajouter sa traduction dans `PROJECTS_EN` (`projects.en.js`), avec la même `id`.
3. Le relier aux compétences dans `SKILLS` (`projects.js`) et, si besoin, à la frise dans `TIMELINE` (`i18n.js`).

La grille, la fiche, la matrice et les filtres se mettent à jour tout seuls.

## Ajouter une vidéo

Voir [docs/VIDEOS.md](docs/VIDEOS.md). En bref : déposer `assets/videos/<id>.mp4`, puis ajouter `video: { src: 'assets/videos/<id>.mp4', poster: 'assets/videos/<id>.jpg' }` au projet.

## Traduction

- Les textes de la page sont écrits en français dans `index.html` et marqués `data-i18n="clé"`.
- Leur version anglaise est dans l'objet `EN` de `i18n.js`.
- La langue de départ suit, dans l'ordre : `?lang=en` dans l'adresse, le dernier choix du visiteur, puis la langue du navigateur.

## Contact et protection de l'adresse email

- L'adresse email n'apparaît **jamais en clair** dans le code ni dans la page. Elle est stockée chiffrée (XOR) et reconstituée uniquement après un vrai clic (`event.isTrusted`) : un robot qui lit la page ou exécute le JavaScript ne la trouve pas.
- Le formulaire passe par [Web3Forms](https://web3forms.com). La clé visible dans le HTML est publique par conception : elle route le message sans exposer l'adresse de destination.
- Protections anti-spam côté client : deux pots de miel, un délai minimum avant envoi, une limite de 3 envois par 10 minutes, et une validation de chaque champ.
- Chaque bouton qui mène au formulaire le pré-remplit selon le contexte (demande de CV, démo d'un projet, question sur un projet).

## Accessibilité et performance

- Navigation au clavier, fiches dans un élément `<dialog>` natif, page figée pendant la lecture d'une fiche.
- Préférence « réduire les animations » respectée partout, y compris pour la vague (simple fondu).
- Aucune librairie JavaScript ; les polices (Archivo, Geist, Geist Mono, licence SIL OFL 1.1) sont hébergées dans `assets/fonts/`.

## Crédits

Conception, design et code : Mathis Bernardé. Polices : Archivo, Geist et Geist Mono (SIL Open Font License).
