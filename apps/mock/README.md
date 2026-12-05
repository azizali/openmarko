# The owner's app (mock)

A clickable proposal for the SEO product as a business owner would use it: the work is done by plays, the owner says yes or no, and the results are shown beside the work. All data is made up (`src/app/data.ts`); state lives in `localStorage`. Product notes are in [PRODUCT.md](../../PRODUCT.md). Earlier mocks: the Search rethink is in git history (`src/next`), the first one on the branch `archive/mock-v1`.

```bash
bun install
bun run dev      # http://localhost:5175 (the mock; the product app is on 5173, the site on 5174)
bun run build
```

## Pages

Everything is in `src/app`.

- `#/`: **Dashboard**. Calls, directions and website visits from Google over a weekly line (4, 12 or 24 weeks) with the weeks work went out numbered; what waits for a yes; where the business shows on Google Maps, Google search and AI answers (each opens its Tracking tab); counts of the work done; the monthly report by email.
- `#/approve/:id`: one draft. Each draft (a service page, a town page, an article, profile categories, a reply to a low review, a profile description) with why it was written, what was found, and the button that publishes it. A draft can be changed before it goes out: **Edit** on a page or article, the reply and the description as text, categories ticked or added. Ask for a change, Skip and Undo.
- `#/activity/todo`, `/done`: **Activity**. One page for the work. **To approve** lists what is written and waits for a yes; **Done** is every run, newest first, each opening to its steps. A draft opens at `#/approve/:id`.
- `#/competitors`: **Competitors**. The business beside the four it is compared with (rating, reviews, new reviews, categories, service pages, top-3 share on the map), what they have that it doesn't with the work that answers each, what they did lately, and adding one to watch. A competitor opens at `#/competitors/:id`: its figures beside yours, where it sits in each keyword's map pack, new reviews a month, and the categories and pages it has that you don't. Map pack entries link here too.
- `#/reviews`: **Reviews**. The rating and its spread, every review with its reply and who sent it. A reply can be edited; a written reply that waits can be changed and posted; a review with none gets one written on request. Also the review link and its QR code (a stand-in drawing, not a scannable code).
- `#/tracking/maps`, `/search`, `/ai`, `/website`: **Tracking**. Every keyword and question that is watched. Google Maps shows each keyword's grid of 49 spots, its top-3 share and the map pack at the door, and opens to the full grid (`#/tracking/maps/:id`). Google search shows position a month ago and now, who is first and what was done. AI answers shows which assistants name the business. Website audit is the site audit. Under each list, **Suggested to track**: track one, change it first, turn it down, **Suggest more**, or add your own.
- **Ask** (the button at the corner of every page): the chat. Its sample questions answer with a link to the page; “Track boiler repair tacoma” adds the keyword.
- `#/plays`, `#/plays/:id`: **Plays**. The 20 plays in five groups, each set to On its own, Ask me first or Off. A play's page shows its steps, the same recipe as JSON (**Show the recipe**), and its recent runs.
- `#/business`: **Your business**. Cover photo, logo and photos (picked images stay in the browser until reload), Name, address and phone, services, towns, what is watched.
- `#/settings/:section`: **Settings**, shaped like the product's: a rail of sections in three groups. The organization: General, Automation (what may be done without asking, the same switches as setup), Emails, Connections, Team (roles and invites), Billing, Archive & delete. The partner: Clients, Whitelabel. You: Profile, Appearance. On a phone `#/settings` is the list.
- `#/start`: setup. The website, what was found, connections, what may be done without asking (safe ones on), and the first plan. Finishing resets the mock's state. Not linked from the app once setup is finished; open it by address.

A play is data: `steps` of `look`, `check`, `compare`, `write`, `ask`, `publish`, `measure`, where the steps after a check run only when it found something (`recipe()` in `data.ts` prints it). The step trail (`StepTrail`, `StepList` in `ui.tsx`) draws that recipe wherever work appears.
