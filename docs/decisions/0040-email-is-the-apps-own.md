# 0040. Email is the app's own; Organizations connect only what they can use

- Status: Accepted
- Date: 2026-12-01
- Affects: integrations, messaging, web
- Amends: [0002](0002-capabilities-not-providers.md) (customers bringing their own email provider)

## Context

Resend, Postmark, SendGrid, Mailgun and SMTP showed in both Platform admin and an Organization's settings. In an
Organization they did nothing useful. Every email this app sends (verification, reset, invitation) goes out under the
app's one sender, set in Platform admin → Email. An Organization's own provider would be asked to send as an address it
doesn't own, and would refuse.

## Decision

- The email providers are `attach: "app"`: only a platform admin connects one (Platform admin → Integrations). The
  Organization's catalog no longer lists them, and connecting one for an Organization is refused.
- The Organization is still named when an email is sent, so its Plan meters `email.sent`.
- Model vendors ([0014](0014-llms-are-integrations-with-an-app-default.md)) and Google Business Profile stay attachable
  to an Organization: a key or account that is the Organization's own is the point.
- **Slack and `notify.send` are removed.** Nothing in the app sent to it, and an incoming-webhook URL is not a key anyone
  expects to bring. A feature that notifies adds the capability back when it exists (git history has the adapter).

## Words

In the product, **Integrations** are the app's own accounts (Platform admin) and **Connections** are an Organization's
own (Settings). In code both are a `Connection`; the API routes keep `connections`.

## Consequences

- A fork that wants per-Organization sender domains adds them as a Partner or Organization sender, not by letting each
  Organization connect a provider.
- Existing Organization-level email Connections (none in production at the time of writing) would stop being listed
  but remain in the database; delete them by hand.
