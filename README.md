# Annapurna

Food-waste reduction platform for India. Households track expiry, businesses
list surplus food cheap or donate it, NGOs claim donations — all within 11 km.

| Folder | What | Run |
|---|---|---|
| [`resqfood/`](resqfood/) | The app — Expo / React Native (phone + web) | `npm install && npx expo start` |
| [`resqfood-server/`](resqfood-server/) | The API — Express + TypeScript + MongoDB | `npm install && npm run dev` |

Each folder has its own README with the details.

Before any commit to the server: `npm run typecheck && npm test`.
