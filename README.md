# Contractors Showdown Exfil Zone Wiki - Quest Tree

## Stack

- Next.js (Page Router)
- React
- Tailwind CSS v4
- LocalStorage for progress

## Run

```bash
npm install
npm run dev
```

Open:

- `http://localhost:3000/zh`
- `http://localhost:3000/en`

## Data

Quest data is generated from the provided trader wiki pages:

```bash
npm run sync:data
```

`sync:data` now also generates Chinese task translation cache.

Generated files:

- `data/traders.json`
- `docs/data-sync-report.md`

## Features implemented

- Canvas-style workflow board (drag to pan, wheel/buttons to zoom)
- Linear quest chain per trader (state auto-syncs previous/subsequent quests)
- Task completion toggle with linear state enforcement (saved locally in browser)
- Chinese/English task text support (title + detail lines)
- Search supports Chinese and Pinyin, with viewport auto-focus to matched nodes
- Task detail page per card
- Bilingual UI (`/zh`, `/en`)
- Light-only theme
