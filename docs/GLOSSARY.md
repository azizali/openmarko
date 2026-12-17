# Glossary

The words the code, the docs and the screens use. Each app forked from the boilerplate adds its own below these.

**App**:
The product this repository is: one deploy, one database. In the platform admin area, "the app's own" means something that belongs to the app rather than to an Organization: its email provider, its default model key.
_Avoid_: project, tenant

**Platform admin**:
A person with the `admin` role on their user: they see the platform admin area (users, Organizations, the app's connections and settings). Made by `ADMIN_EMAILS` or by another platform admin. Independent of any Organization Role. The sidebar shows it beside their Role.
_Avoid_: admin (alone, it is easily taken for the Organization Role), operator, superuser

**Organization**:
The space a customer works in: its people, Roles, settings, connections and data. A person can belong to several.
_Avoid_: workspace, company, tenant, account

**Member**:
A person with access to an Organization, with a Role in it.
_Avoid_: user (for a member), seat

**Role**:
What a Member may do in an Organization: a level (None, View, Edit, Publish or Full) for everything, per group and per resource, or a hand-picked list of actions. Owner, Manager, Editor and Viewer are built in (Manager is stored as `admin`; it is not the Platform admin); each Organization can add its own. One Role per Member, no exceptions.
_Avoid_: permission set, access level

**Action**:
One thing a Role can allow on a resource, such as `member.update` or `ai.chat`. Each sits at a level, so setting a level grants every Action up to it.
_Avoid_: permission, scope

**Module**:
One folder under `modules/`, owning its tables, routes, jobs and events, declared in a manifest. Core modules are always on; optional ones are switches in `app.config.ts`.

**Feature**:
A switch an Organization turns on or off in Settings → Features, declared in `app.config.ts`. A feature is on when its module is enabled, the Plan allows it and the Organization has it on.
_Avoid_: flag, toggle (in what people read)

**Plan**:
What an Organization or Partner pays for. Each Plan sets its own Entitlements and meters; nothing in the app depends on a Plan's name. A default Plan applies to any Organization without one.
_Avoid_: tier, package, subscription (the subscription is the paying arrangement)

**Entitlement**:
One thing a Plan allows, as a number: a feature (on or off), a limit (how many), an Action taken away, or `partner`.
_Avoid_: quota, allowance

**Meter**:
A unit of metered use a Plan sells (`llm.tokens`, `email.sent`): how many are included per month and what happens past that (block, charge, or only with the Organization's own key).

**Integration**:
The app's own account with an outside service (the email provider, a default model key), set by a platform admin in Platform admin → Integrations and used by every Organization without its own. In code it is a `Connection` with `target_type = 'app'`; the catalog entry is a `Provider`.
_Avoid_: plugin, tool

**Capability**:
Something the app needs done that a Provider can supply (`email.send`, `llm.complete`). Features depend on Capabilities, never on one Provider.

**Connection**:
One connected Provider, with its encrypted credentials. In the product the word means an Organization's own (Settings → Connections: a model key, Google Business Profile); the app's own are Integrations. Email is the app's alone ([ADR 0040](decisions/0040-email-is-the-apps-own.md)). In code both are a `Connection`.

**Assistant**:
A model, instructions and the knowledge bases it answers from, owned by an Organization. Its chat widget can answer on websites it allows.
_Avoid_: bot, agent

**Tool**:
Something a Module lets the Assistant do in a Member's chat: read the Organization's data, or propose a Task. Offered only when the Member's Role allows its Action; visitors on a website get none.
_Avoid_: function, skill, action (an Action is what a Role allows)

**Chat widget**:
The floating chat button and its panel, with past chats and a new chat. The panel floats, docks to the side of the page, or goes wide over most of the screen. Members have one in the app, answering as the widget their Organization is offered (the **in-app widget**); a website embeds an Assistant's with one script tag, for its anonymous visitors. The button can be dragged anywhere on the page. The app's Widgets page is where an Organization makes them: on screen a widget and its Assistant are one thing.
_Avoid_: chatbot, copilot, bubble

**In-app widget**:
The widget the chat button inside the app answers as. The nearest choice wins: the Organization's own, its Partner's (reaching its Clients), the app's (reaching everyone), then the Organization's **built-in widget**, a starter with no instructions and the default model that every Organization has and none can delete. Until it is renamed or given a greeting, the chat shows the app's own assistant name and greeting; after, its own, and the model answers to its name. A widget chosen from another Organization answers with its owner's knowledge and model, and its owner is metered.

**Knowledge base**:
An Organization's documents, chunked and embedded, searched by meaning and by words.

**Task**:
A change the app or a person proposes, applied with one click and undone with another. Auto-apply applies it on its own when the Organization allows that Action. People see Tasks as **Changes** on the Automation page; the word Task is for the code and these docs.

**Auto-apply**:
Per Action, what the assistant may do on its own: **On** (applied at once), **Ask me first** (`ask`, the default: the Task waits for Apply) or **Off**. Set per Organization. The stored setting and Role resource keep the id `autopilot`.
_Avoid_: Autopilot, automation level

**Dashboard**:
The app's first page (`/`): where the business stands and what was done this week. With SEO, one Location's map standing (the share of its area in Google Maps' top 3, a month ago and today, with what was done in the month), its other figures and Google profile results, then what needs someone and what was done this week. There is no separate SEO overview.
_Avoid_: home, overview

**Run**:
One execution of a job for an Organization, shown with its cost.

**Activity**:
The log of who did what, written in the same transaction as the change.

**Partner**:
A business that creates and manages Client Organizations and shows its own brand to them. An Organization on a Plan with `partner`. Optional module.
_Avoid_: agency, reseller

**Client**:
What a Partner calls an Organization it manages. It is an Organization, not a separate thing.

**Whitelabel**:
A Partner's name, logo, colour and assistant name in place of ours, on everything its Clients and its own people see.

## SEO

**Location**:
A business an Organization tracks in SEO: a place customers visit, with at most one Google Business Profile. An Organization can have several. A draft until it's launched.
_Avoid_: business (in code), store, branch

**Emergency work**:
Whether a Location takes emergency or same-day work, as its owner said at Setup or in Settings (yes, no, or not answered). Only a yes lets the emergency play, and any emergency search, service or category, be suggested ([ADR 0046](decisions/0046-emergency-work-is-the-owners-to-say.md)).

**Website**:
A domain one or more Locations use. Google search positions are read for it.

**Check**:
One look at where a Location shows: Google Maps (a grid of searches around it), Google search, or AI answers; or one Site audit of its Website. A cycle of checks runs on the Location's schedule and is one Run.
_Avoid_: scan (except for one keyword's map grid)

**Site audit**:
A crawl of a Location's Website and the issues found in it, each with its severity, the checks it holds back and how to fix it. Its errors and warnings become To-dos. Health (0 to 100) sums it up.
_Avoid_: site scan, SEO audit (for the whole SEO section)

**Key page**:
A page of a Location's Website it most wants customers to land on, chosen by a Member for some tracked keywords. Pages of the site about those keywords should link to it; the links to add (a To-do, done by hand) come from the Site audit's crawl.
_Avoid_: money page, landing page (an ad's), link building (that's links from other sites: backlinks)

**Backlink**:
A link to a Location's Website from another website. Yours are read monthly (a `backlinks` check), with the totals of the competitors picked on the Backlinks page; a picked competitor's are read when someone asks. The websites linking to competitors and not to you are the **link gap**, and the best of them become To-dos to get a link (done by hand).
_Avoid_: inbound link, referring domain (the provider's word for a website that links), citation (a listing of the business's details, linked or not)

**Rankings**:
The pages of SEO that say where a Location stands and who beats it: Google Maps, Google search, AI answers, Competitors. A group in the sidebar, beside **Presence** (Google profile, Website).
_Avoid_: monitoring

**To-do list**:
A Location's open To-dos from every source (the Site audit, Key pages, the Google Business Profile, what to track, where to get listed), grouped by the Play that made it. It is **To-do** in the sidebar, with how many are open beside it.

**Grid**:
The spots around a Location that Google Maps is searched from, 5, 7 or 9 a side. "Top 3 in 31 of 49 spots" counts them.

**Competitor**:
A business or site that shows up for a Location's keywords or questions. Found, not typed in; a Member can add one by hand or hide one. Different per channel (Maps, Google search, AI answers) and per keyword.

**Question**:
What a Location asks the AI assistants, the way a customer would ask it.
_Avoid_: prompt (in what people read)

**Play**:
A known way to rank a business better on Google, run over a Location's data: it makes To-dos. One file each in `modules/seo/src/plays/` and [docs/features/seo/plays.md](features/seo/plays.md).
_Avoid_: playbook, recipe, formula

**To-do**:
Something to do next for a Location, made from what the checks found, saying what it was based on. Applying one is a Task, so it can be undone. People see it as a to-do in the To-do list. In code it is `Todo`, in the table `todos`. Not a Role's Action.
_Avoid_: suggestion, recommendation, insight, action item
