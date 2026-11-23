# Annapurna

Food-sharing platform for India. Businesses post extra food — donated free to
verified NGOs, or sold cheap to anyone nearby — before it goes to waste.
Installable web app, phone first, in English and Hindi.

Plan: [`docs/PLAN.md`](docs/PLAN.md) · Detailed spec: [`docs/SPEC.md`](docs/SPEC.md)

| Folder | What | Run |
|---|---|---|
| [`web/`](web/) | **The app** — installable web app (PWA), React + Vite | `npm ci && npm run dev` |
| [`resqfood/`](resqfood/) | Legacy Expo app — being replaced by `web/` | `npm install && npx expo start` |
| [`resqfood-server/`](resqfood-server/) | The API — Express + TypeScript + MongoDB | `npm install && npm run dev` |

Commands for every folder are in [`CLAUDE.md`](CLAUDE.md).

Before any commit to the server: `npm run typecheck && npm test`.
