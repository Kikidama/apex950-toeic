# Apex950 — Prépa TOEIC Gratuite (Édition Partagée)

Application web **100 % gratuite et autonome** d'entraînement au TOEIC Listening & Reading (objectif 950/990), hébergée en statique sur GitHub Pages.

👉 **Accès direct** : https://kikidama.github.io/apex950-toeic/

## Contenu inclus (0 €, sans compte)
- **1 217 questions originales vérifiées** (Parts 1 à 7, équilibrées en lettres et sans biais de longueur) :
  - **3 tests blancs complets réservés (3 × 200 questions · 2 h)**, isolés de l'entraînement.
  - **617 questions d'entraînement** dédiées + **Test diagnostic (40 q. L+R)**.
- **641 pistes audio MP3 pré-générées** (Microsoft Edge Neural TTS, accents US/UK/AU/CA mélangés, lecture orale des questions Parts 3–4 en conditions examen).
- **48 visuels SVG Part 1**, **434 mots de vocabulaire business** et **8 fiches de grammaire**.
- **Révisions espacées SM-2 (SRS)**, **Mode Objectif 950 adaptatif** et **Drills de vitesse**.

## Confidentialité & progression personnelle
- Aucun compte ni inscription n'est nécessaire.
- La progression de chaque utilisateur (tentatives, stats, cartes SRS, tests blancs passés) est enregistrée **localement dans son propre navigateur** (`localStorage`).
- Pour sauvegarder ou transférer sa progression sur un autre PC/téléphone : utiliser les boutons **Exporter** / **Importer** (`.json`) dans la barre latérale.

## Développement local
```bash
npm install
npm run dev
```

## Build statique (GitHub Pages)
```bash
NEXT_PUBLIC_BASE_PATH=/apex950-toeic npm run build
```
Le workflow [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) déploie automatiquement le dossier `out/` sur GitHub Pages à chaque push sur `main`.
