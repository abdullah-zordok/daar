# دَار | DAAR

DAAR | Arabic furniture marketplace with room planning and inventory tools

سوق أثاث عربي تجريبي مستقل. جميع الأسماء والقطع والأسعار والطلبات محاكاة. البيانات محلية لكل متصفح ومنفذ، دون مصادقة أو دفع أو رسائل خارجية.

## Quick start

Node.js 24 and npm

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by the development server. The production build is in `dist/`.

This portfolio demo runs in the browser. Use sample data only.

The room planner opens as a 3D room on hardware WebGL and as a 2D plan elsewhere. Both edit the same plan. `node qa/room3d-browser.mjs` checks dragging, touch scrolling, undo and the fallbacks against the production build (needs Chrome).

The front page (`/`, `Welcome.tsx`) explains the idea before anything is for sale. The logo opens as a real door, scrolling walks through it into a room, and the same room turns into a 3D view and a measured plan. Its fit tool uses the shop's own rules and hands the chosen room to the planner. The rooms start at `/rooms/0`. Scrolling effects are plain CSS scroll timelines, so browsers without them, and visitors who prefer reduced motion, get a still version of the same page. `node qa/welcome-browser.mjs` checks it, and `node qa/idea-shots.mjs` rebuilds its planner pictures.

An empty plan opens in 2D, so the 3D code loads only once there is something to show or the shopper asks for it. The advanced planner tools are folded under "المزيد من الأدوات" ("More tools").

Every product page has "هل تناسب غرفتي؟" ("Will it fit my room?"). The shopper types the room size, sees the piece to scale in 3D or 2D with the space left around it, and gets smaller alternatives when it is tight. `roomFit.ts` holds the rules and `arrival.ts` works out the simulated delivery days per city. Room size stays in this browser.

Prices are illustrative. `reprice()` moves an older saved copy to the current demo prices, but leaves prices edited in the seller screen and past orders alone.

[Asset credits and licensing](ASSETS.md)
## DAAR domain and optional workspace backup

Local shopping and editing use the DAAR IndexedDB record. Only an explicit toolbar save captures the latest committed document. A restore replaces that record before reloading, and reset writes a fresh DAAR state. Neither operation clears unrelated browser data. Unsaved edits are excluded. Uploaded assets, photo overrides, messages, free-form decisions and logs are omitted. Custom product, design, board and collection labels are replaced with generic labels. Restore therefore does not reproduce these local details.

On Node 24, run `npm test`, `node --experimental-strip-types --test qa/domain-cloud.test.mjs` and `npm run build`. The side-effect-free `fixture()` in `qa/fixture.mjs` supplies a two-maker example with a saved chair and lamp, an order and a separate cart line. The return test sells two chairs from six and receives one resalable unit, giving balances of 6, 4, 5 and 5 after replay.

The synchronous projector in `server/domain.ts` checks Zod schemas, references, dimensions, integer halalas, shipment arithmetic, prior receipts, numbered returns and inventory revisions. It derives nine table projections and a summary with the current cart quote and stock shortages. Cart entries may remain after stock runs out. Sales and received resalable units are counted relative to the prior snapshot. Additional stock revisions allow seller stocktakes. Historical rates are checked for compatibility with allowed integer percentages because the receipt stores amounts, not the original rates. This guest demo cannot independently authenticate physical counts or historical offline prices. Older orders without stock revisions may require reconciliation. Input is limited to 512 KiB and 2,500 projected rows.

## Guest workspace API

الحفظ السحابي اختياري لكل متصفح. استخدم بيانات تجريبية فقط. الحفظ والاستعادة والحذف تتم من زر السحابة. مسح ملفات تعريف الارتباط يفقدك الوصول للنسخة المحفوظة.

The local UI works offline after loading. A manual save sends a validated snapshot to a Node Vercel Function. No sign-in is required. The server uses Zod, Drizzle and PostgreSQL. A random HttpOnly cookie identifies this browser for 30 days of inactivity. Only its scoped hash is stored in the database. Restore explicitly before editing a copy from another tab. A version conflict preserves the local changes and rejects the write.

1. Use Node 24 and run `npm ci`. In a disposable local PostgreSQL database run `db/schema.sql` once as an administrator. Set the generated application role's password separately using psql's `\password`.
2. Set `DATABASE_URL` in the server process environment with that restricted role. Use a loopback host for local tests. Never expose the URL through a Vite variable.
3. Run `npm test`, `npm run build`, `npm run test:api` and `npm run preview:api`. The standard front-end dev server alone does not serve the API. Integration tests require a disposable local database.
4. Deploy with the normal build command and a sensitive `DATABASE_URL` pointing to Supabase's transaction pooler on port 6543. Schedule `db/expire.sql` hourly as the migration owner. The build generates the server bundle outside the static site.

The endpoint at `/api/workspace` requires the header `X-Workspace: 1`. GET reads the snapshot. PUT and DELETE require same-origin JSON and a matching version. Writes replace the snapshot and its domain rows in one transaction under row-level security. Limits include 512 KiB input, 2,500 projected rows and 40 writes per IP per minute. Only use sample data.

