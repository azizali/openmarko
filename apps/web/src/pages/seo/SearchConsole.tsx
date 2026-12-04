// The Location's website in Google Search Console, on Search settings: which property it's linked to, and a drawer to
// connect a Google account that can read it (its own Connection, often not the one with the Business Profile), pick
// the property (only the website's own: its clicks must be for the site the audit crawls), link or unlink it, and
// disconnect. Read only: the app
// reads which pages get clicks from Google search, and for which searches; the links play links from those pages.
// The Dashboard shows a row offering it while the website isn't linked (ConnectSearchConsoleRow).
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Plug } from "lucide-react";
import { Badge, Button, Drawer, Field, Select } from "../../components/ui";
import { GoogleIcon } from "../../components/GoogleMarks";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { fmtDate, messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, seoApi } from "./api";
import { connectGoogle } from "./fields";
import { useSeo } from "./Seo";

/** Google's name for a property, as a person reads it: the domain, or the address. */
export const propertyLabel = (site: string) => (site.startsWith("sc-domain:") ? `${site.slice("sc-domain:".length)} (whole domain)` : site);

/** What the section shows: linked to which property, and when its clicks last came in; or why not. */
export function LinkedSearchConsole() {
  const { location } = useSeo();
  const sc = location.searchConsole;
  if (!location.website) return <p className="text-[13.5px] text-muted">Add the website under Business first.</p>;
  if (!sc) return <p className="text-[13.5px] text-muted">Not linked. Internal links are picked from the site audit until it is.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
      <Badge tone="good">Linked</Badge>
      <span>{propertyLabel(sc.property)}</span>
      <span className="text-muted">{sc.syncedAt ? `· clicks as of ${fmtDate(sc.syncedAt)}` : "· bringing in clicks"}</span>
    </div>
  );
}

export function SearchConsoleDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { orgId, location, reload } = useSeo();
  const toast = useToast();
  const here = locationApi(orgId, location.id);
  const found = useLoad(() => here["search-console"].get(), [orgId, location.id]);
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState(false);
  const fb = useFeedback(open);
  const linked = location.searchConsole?.property ?? null;

  const link = async (to: string | null) => {
    setBusy(true);
    const r = await here["search-console"].put({ site: to });
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), to ? "Could not link" : "Could not unlink");
    await reload();
    onClose();
  };
  const connect = async () => {
    setBusy(true);
    const error = await connectGoogle(orgId, `/seo/settings?location=${location.id}&link=search-console`, "google_search_console");
    setBusy(false);
    if (error) fb.fail(error, "Could not connect");
  };
  const disconnect = async () => {
    if (!confirm("Disconnect Search Console? Every website is unlinked, and links are picked from the site audit again.")) return;
    setBusy(true);
    const r = await seoApi(orgId)["search-console"].connection.delete();
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), "Could not disconnect");
    toast.success("Search Console disconnected");
    await reload();
    onClose();
  };

  const data = found.data;
  const list = data?.properties ?? [];
  const chosen = site || data?.match || list[0]?.site || "";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void link(chosen);
  };
  const connectButton = (
    <Button type="button" variant="primary" disabled={busy} onClick={() => void connect()}>
      Connect Search Console
    </Button>
  );

  return (
    <Drawer open={open} onClose={onClose} title="Google Search Console" onSubmit={submit} feedback={<Feedback {...fb.props} />}>
      {!location.website ? (
        <p className="text-[13.5px] text-muted">Add {location.name}'s website under Business first.</p>
      ) : found.error ? (
        <LoadError what="your Search Console sites">{found.error}</LoadError>
      ) : !data ? null : !data.connected ? (
        <div className="space-y-4">
          <p className="text-[13.5px] text-muted">
            Sign in with a Google account that can see {location.website} in Search Console. It can be a different account from the one with
            your Business Profile. The app only reads: which pages get clicks from Google, and for which searches.
          </p>
          {connectButton}
        </div>
      ) : linked ? (
        <div className="space-y-4">
          <p className="text-[13.5px]">
            {location.website} is linked to {propertyLabel(linked)}. Every location on this website uses it.
          </p>
          <Button type="button" variant="danger" disabled={busy} onClick={() => void link(null)}>
            Unlink
          </Button>
        </div>
      ) : list.length === 0 ? (
        <p className="text-[13.5px] text-muted">
          The connected Google account can't see {location.website} in Search Console. Add it there, or connect an account that can see it.
          Only this location's own website can be linked, so its clicks match the pages the site audit checks.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Linkable all the same, so the play can be tried without Google; connecting a real account replaces it. */}
          {data.stub && (
            <div className="space-y-2 rounded-lg bg-hover px-3 py-2.5 text-[13px]">
              <p className="text-muted">These are sample numbers, not your Search Console.</p>
              <Button type="button" size="sm" disabled={busy} onClick={() => void connect()}>
                Connect your Google account
              </Button>
            </div>
          )}
          {list.length > 1 ? (
            <Field label={`Which Search Console property of ${location.website}?`}>
              <Select value={chosen} onChange={(e) => setSite(e.target.value)}>
                {list.map((p) => (
                  <option key={p.site} value={p.site}>
                    {propertyLabel(p.site)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className="text-[13.5px]">
              Link {propertyLabel(chosen)}, the Search Console property of {location.website}.
            </p>
          )}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Linking…" : "Link"}
          </Button>
        </div>
      )}
      {data?.connected && (
        <div className="mt-6 border-t border-line pt-4">
          <Button type="button" size="sm" variant="danger" disabled={busy} onClick={() => void disconnect()}>
            Disconnect Search Console
          </Button>
        </div>
      )}
    </Drawer>
  );
}

/**
 * The Dashboard's row while the website isn't linked: one button that signs in to Google when Search Console isn't
 * connected yet, and otherwise opens Search settings with Search Console to pick the site.
 */
export function ConnectSearchConsoleRow() {
  const { orgId, location } = useSeo();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const to = `/seo/settings?location=${location.id}&link=search-console`;
  const connect = async () => {
    setBusy(true);
    const r = await locationApi(orgId, location.id)["search-console"].get();
    if (r.error) {
      setBusy(false);
      return toast.error(messageOf(r.error), "Could not connect Search Console");
    }
    if (r.data.connected) return navigate(to);
    const error = await connectGoogle(orgId, to, "google_search_console");
    setBusy(false);
    if (error) toast.error(error, "Could not connect Search Console");
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
      <p className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-[13.5px]">
        <Plug size={15} className="shrink-0 text-muted" aria-hidden />
        Connect Search Console to see which pages of {location.website} get clicks from Google, and link from those first.
      </p>
      <Button size="sm" icon={<GoogleIcon product="search_console" size={15} />} disabled={busy} onClick={() => void connect()}>
        Google Search Console
      </Button>
    </div>
  );
}
