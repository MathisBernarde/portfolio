# Portfolio — Mathis Bernardé

Portfolio de développeur full-stack en HTML, CSS et JavaScript, **sans framework, sans template et sans dépendance JavaScript**.
*Full-stack developer portfolio, no framework, no template. Available in French and English.*

**En ligne : [mathis-bernarde.fr](https://mathis-bernarde.fr)** · *Live: [mathis-bernarde.fr/en/](https://mathis-bernarde.fr/en/)*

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
assets/fonts/       Polices hébergées (Archivo, Geist, Geist Mono : SIL OFL 1.1, voir OFL.txt)
assets/videos/      Vidéos de présentation des projets
stats.js            Mesure d'audience côté site (sans cookie)
server/             Collecte, liens courts, tableau de bord /stats, installation serveur
tools/              Génération des pages pour les moteurs de recherche et des images de partage
en/, projets/       Pages générées : accueil anglais, une page HTML par projet (FR et EN)
robots.txt, sitemap.xml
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

La grille, la fiche, la matrice et les filtres se mettent à jour tout seuls. Il reste à régénérer les pages pour les moteurs de recherche (voir ci-dessous).

## Référencement

Le site reste une page unique, mais les moteurs de recherche (et les assistants IA, qui n'exécutent souvent pas le JavaScript) reçoivent aussi du HTML complet :

- `/en/` : la page d'accueil en anglais, écrite en HTML ;
- `/projets/<id>/` et `/en/projects/<id>/` : une page par projet et par langue, avec la fiche complète ;
- dans chaque page : adresse canonique, `hreflang`, aperçu de partage (Open Graph) et données structurées schema.org (`Person`, `ProfilePage`, `BreadcrumbList`) ;
- `sitemap.xml`, `robots.txt`, et IndexNow pour Bing à chaque mise en ligne (`server/bin/indexnow.php`).

Après toute modification de `index.html`, `i18n.js`, `projects.js` ou `projects.en.js` :

```bash
node tools/build-seo.mjs                          # pages, plan du site (php server/tests/run.php signale un oubli)
node tools/og-images.mjs <dossier avec Playwright>  # images de partage, seulement si un projet change de nom ou de visuel
```

## Ajouter une vidéo

Déposer `assets/videos/<id>.mp4`, puis ajouter `video: { src: 'assets/videos/<id>.mp4', poster: 'assets/videos/<id>.jpg' }` au projet.

## Traduction

- Les textes de la page sont écrits en français dans `index.html` et marqués `data-i18n="clé"`.
- Leur version anglaise est dans l'objet `EN` de `i18n.js`.
- La langue de départ suit, dans l'ordre : la page `/en/` (toujours en anglais), `?lang=en` dans l'adresse, le dernier choix du visiteur, puis le français.
- La langue du navigateur est suivie par le serveur (`server/apache/folio-common.conf`) : un visiteur qui ne préfère pas le français est envoyé (302) de `/`, `/projets/…/` et `/articles/…` vers la même page en anglais. Les robots des moteurs n'annoncent pas de langue : ils voient chaque version à son adresse.

## Contact et protection de l'adresse email

- L'adresse email n'apparaît **jamais en clair** dans le code ni dans la page. Elle est stockée chiffrée (XOR) et reconstituée uniquement après un vrai clic (`event.isTrusted`) : un robot qui lit la page ou exécute le JavaScript ne la trouve pas.
- Le formulaire passe par [Web3Forms](https://web3forms.com). La clé visible dans le HTML est publique par conception : elle route le message sans exposer l'adresse de destination.
- Protections anti-spam côté client : deux pots de miel, un délai minimum avant envoi, une limite de 3 envois par 10 minutes, et une validation de chaque champ.
- Chaque bouton qui mène au formulaire le pré-remplit selon le contexte (demande de CV, démo d'un projet, question sur un projet).

## Accessibilité et performance

- Navigation au clavier, fiches dans un élément `<dialog>` natif, page figée pendant la lecture d'une fiche.
- Préférence « réduire les animations » respectée partout, y compris pour la vague (simple fondu).
- Aucune librairie JavaScript ; les polices (Archivo, Geist, Geist Mono, licence SIL OFL 1.1) sont hébergées dans `assets/fonts/`.

## Crédits et licence

Conception, design et code : Mathis Bernardé. Polices : Archivo, Geist et Geist Mono (SIL Open Font License).

Le code est sous licence MIT (voir `LICENSE`) : réutilisable en citant son auteur. Les textes, la photo, les vidéos et le logo n'en font pas partie : tous droits réservés.
