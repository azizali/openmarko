# Backlog

Work that is agreed and not built. Each item says what it is for and what it needs, so whoever picks it up starts from the same page. An item that is built moves into the docs for its feature and leaves this list; one that needs a design decision becomes an ADR first.

## Notifications

**What.** A notification system as its own optional module, `notifications`: things that happen in the app show in a **bell** in the web app's top bar, and the same notice can also go out by **email**, **text (SMS)** and other channels a fork adds.

**Why first.** Several pieces already have something worth telling a person and no way to say it unless they open the page:

- a new 1 or 2 star Google review arrives (SEO → Reviews), or reviews have waited for a reply a long time;
- a check finishes, or fails, or a ranking drops sharply;
- a to-do was applied, or Auto-apply failed;
- a Task needs approval; an Integration or Connection stopped working (Google asked to sign in again).

**Shape, to settle in an ADR before building.**

- **The module offers a hook, like billing and knowledge.** Other modules never import it. They reach it through a kernel hook (`notifyOf(ctx)`) whose default does nothing, so a fork with the module off still builds, boots and passes `bun run check`. A module says *what happened* (a kind, who it is for, a title, a link to the page); the notifications module decides who sees it and how.
- **The bell.** An unread count, a list newest first, mark one or all as read, and each item opens the page it is about. Per member, inside an Organization.
- **Channels.** `in_app` always; `email` through the messaging module (the app's own sender, [0040](decisions/0040-email-is-the-apps-own.md)); `sms` as a new capability with a provider adapter (stub or live per [0029](decisions/0029-stub-or-live-is-set-on-the-connection.md)); others (push, Slack, a webhook) added as adapters later, with the capability back in the catalog when one exists.
- **Preferences.** Per member, per kind of notice and channel: on or off, and immediately or in a daily digest. An Organization sets defaults; a member overrides. A notice about money or security cannot be switched off.
- **Delivery.** Through the event outbox ([0009](decisions/0009-events-through-an-outbox.md)), so a notice is written once, delivered at least once, and never twice to the same channel. A failed channel is retried, then recorded; it doesn't block the others.
- **Limits.** The Plan meters email and text sent (`email.sent` exists; add `sms.sent`). Quiet hours and a cap per hour so a burst of reviews is one message, not twenty.
- **Roles.** Who can receive which kinds follows the permissions they already have (someone who can't see Reviews isn't told about them).

**Needs.** An ADR for the hook and the preferences model; a glossary entry for **Notification** before any code; the `notifications` schema and migration; the bell in `apps/web`; the SMS capability and a first provider; the first consumers (SEO's new low-star review and the reviews to-do); docs in `docs/modules.md` for how a module raises a notice.

**Not in the first piece.** Replying to a notice from the channel (answering a review by text), per-Location routing inside an Organization, and a mobile app's push.
