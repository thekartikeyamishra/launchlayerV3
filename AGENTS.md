# LaunchLayer: notes for AI coding sessions
- npm only. Never add another lock file.
- Run `npm run verify` before calling anything done.
- Domain logic goes in `src/lib/content` as pure functions with tests. Outside calls go through adapters in `src/lib/server`.
- New data is server-only through `Store`. Do not loosen `firestore.rules`.
- Private routes use `route(permission, handler)` from `src/lib/server/api.ts`.
- Structured data uses `jsonLd()`. Never `JSON.stringify` into a `<script>`.
- URLs come from `SITE_URL`. Never set a canonical in the root layout.
- Import data functions from `src/lib/db.ts`, never `db-core.ts` or the Firebase SDK, in public pages.
- Paid access comes only from `syncOrder`, which asks the provider. Never trust the browser or a webhook body.
- `LumiFace.tsx` and `scripts/make-icons.mjs` draw the same character. Change both together.
- Three.js may only be imported by `src/components/world/scene.ts`.
- Sounds only answer something the person did. Never invent scarcity or numbers.
- Public writes go through `src/lib/server/board.ts` with a daily limit. Never let a browser write a count.
- Change several documents with `txMany`, so they change together or not at all.
- Refunds, roles and suspensions always write to the audit log.
- AI cannot approve, publish or delete. Never invent numbers: unknown is shown as unknown.
- `NEXT_PUBLIC_*` must be written in full (`process.env.NEXT_PUBLIC_X`) to exist in the browser.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
