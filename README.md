# Apex TOEIC — Prépa TOEIC Gratuite (Édition Partagée)

Application web **100 % gratuite, autonome et sans compte** d'entraînement au TOEIC Listening & Reading (objectif personnalisable de **500 à 990**), hébergée en statique sur GitHub Pages.

👉 **Accès direct en ligne** : https://kikidama.github.io/apex950-toeic/  
📦 **Code source GitHub** : https://github.com/Kikidama/apex950-toeic

---

## Contenu inclus (0 € à vie)
- **1 217 questions originales vérifiées** (Parts 1 à 7, équilibrées en lettres `A/B/C/D` et sans biais de longueur) :
  - **3 tests blancs complets réservés (`3 × 200 questions · 2 h`)**, strictement isolés de l'entraînement.
  - **617 questions d'entraînement** dédiées + **Test diagnostic (`40 q. L+R`)** avec fourchette conservatrice `/990`.
- **641 pistes audio MP3 pré-générées** (Microsoft Edge Neural TTS, accents US/UK/AU/CA mélangés, lecture orale des questions Parts 3–4 avec pause de 8 s en conditions examen).
- **48 visuels SVG Part 1**, **434 mots de vocabulaire business** et **8 fiches de grammaire**.
- **Révisions espacées SM-2 (`/srs`)**, **Parcours adaptatif & Drills de vitesse (`/mode-950`)**, **Statistiques (`/stats`)** et **Banque paginée (`/questions`)**.

---

## Objectif personnalisable & adaptation automatique
Au premier lancement (et à tout moment via **`Objectif ✎`**), chaque utilisateur définit son score cible TOEIC (**`500 → 990`** par pas de 5 points, avec raccourcis `600 · 700 · 750 · 800 · 850 · 900 · 950`). Toute l'application s'adapte automatiquement :

| Objectif choisi | Seuil adaptatif | Palier visé (consolidation → cible) | Cadence Part 5 | Cadence Part 7 | Vocabulaire prioritaire |
|---|---:|---|---:|---:|---|
| **500 – 675** | ≥ 70 % | `600` → `600–750` | ≤ 30 s/q (15 min) | ≤ 75 s/q | Essentiel (`700`) |
| **680 – 795** | ≥ 75 % | `600` → `750` | ≤ 25 s/q (13 min) | ≤ 70 s/q | Essentiel (`700`) |
| **800 – 895** | ≥ 80 % | `600–750` → `900` | ≤ 22 s/q (11 min) | ≤ 65 s/q | Avancé (`850`) |
| **900 – 990** | ≥ 85 % | `750–900` → `900–950` | ≤ 20 s/q (10 min) | ≤ 60 s/q | Expert (`950`) |

---

## Confidentialité, sauvegarde & remise à zéro
- **Aucun compte requis** : la progression de chaque personne (tentatives, scores, cartes SRS, tests blancs passés, objectif) est enregistrée **uniquement dans son navigateur** (`localStorage`, clé `apex950_toeic_state_v2`).
- **Exporter / Importer (`.json`)** : boutons disponibles dans la barre latérale pour sauvegarder ou transférer sa progression vers un autre PC/téléphone.
- **Réinitialiser (repartir à 0)** : bouton accessible depuis toutes les pages (barre latérale, menu mobile et `/stats`) avec confirmation et proposition d'export JSON préalable.

---

## Architecture & développement local
- **Stack** : Next.js 15 (export statique `output: "export"`), React 19, TypeScript, Tailwind CSS v4, Zod, Vitest.
- **Banque statique** : `public/bank/{questions,groups,vocabulary,grammar}.json`, `public/audio-cache/*.mp3`, `public/images/part1/*.svg`.
- **Moteur local navigateur** : `src/lib/client-store/{bank,storage,api,useBankAndState}.ts` + `src/lib/toeic/{target-profile,adaptive,scoring,mock-exam}.ts`.

```bash
npm install
npm run dev      # Développement local (http://localhost:3000)
npm test         # Suite Vitest (8 fichiers, 27 tests dont tests anti-biais)
```

### Build & déploiement statique (GitHub Pages)
```bash
NEXT_PUBLIC_BASE_PATH=/apex950-toeic npm run build
```
Le dossier généré `out/` (accompagné d'un fichier `.nojekyll`) est publié sur la branche `gh-pages` de ce dépôt.
