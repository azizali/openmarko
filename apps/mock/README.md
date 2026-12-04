# Search rethink (mock)

A clickable proposal for Search (the SEO module). All data is made up (`src/next/data.ts`); state lives in `localStorage`. The earlier mock (CRM, ads, prospects, social, the first SEO pages) is kept on the branch `archive/mock-v1`.

```bash
bun install
bun run dev      # http://localhost:5175 (the mock; the product app is on 5173, the site on 5174)
bun run build
```

## Pages (`#/next`)

Everything is in `src/next`; any other address opens Insights.

- `#/next/start`: onboarding. Find the business by website or Google name; it fills in services, areas, competitors and what to track for you to change; optional Google connections; Autopilot defaults. `?site=` pre-fills the field.
- `#/next`: Insights. Four figures, a slim prompt for missing Google connections, then what competitors have that you don't, each with its fix drafted, done by Autopilot, or left to you.
- `#/next/competitors/:id`, `#/next/content`, `#/next/autopilot`, `#/next/connections`.
- The chat stays open on the right on desktop and is the **Ask** tab on a phone. Its suggested questions answer with widgets (`src/next/chat.ts`).

State lives in `localStorage`; opening `#/next/start` resets it.
