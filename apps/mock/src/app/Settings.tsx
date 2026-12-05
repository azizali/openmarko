import { useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router";
import {
  Archive,
  Bell,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Handshake,
  Lock,
  Paintbrush,
  Palette,
  Plug,
  Store,
  UserRound,
  UsersRound,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Badge,
  Field,
  Input,
  Segmented,
  Select,
  Toggle,
  cn,
} from "../components/ui";
import { setThemeMode, useThemeMode, type ThemeMode } from "../lib/theme";
import BusinessProfile from "./Business";
import { business, connections } from "./data";
import { PlaybookList } from "./Playbooks";
import { says } from "./Start";
import { set, useStore } from "./store";
import { Button, Card, CardTitle } from "./ui";
import { Pick, useImages } from "./uploads";

// Settings, shaped like the product's: one rail, three groups. The open organization, shared by everyone on it; the
// partner (an agency) that manages it; and you. Each section is its own address. Sample people and plans are made up.

const partner = "Tideline Marketing";

type Section = {
  id: string;
  label: string;
  icon: LucideIcon;
  page: () => ReactNode;
  sub?: string;
};

const groups: { title: string; sections: Section[] }[] = [
  {
    title: business.name,
    sections: [
      { id: "general", label: "General", icon: Building2, page: General },
      {
        id: "business",
        label: "Business profile",
        icon: Store,
        page: BusinessProfile,
        sub: "Design your Google Business Profile here: photos, hours, services and the rest. The work done for you starts from the same facts.",
      },
      { id: "playbooks", label: "Playbooks", icon: Workflow, page: PlaybookList },
      {
        id: "automation",
        label: "Automation",
        icon: Zap,
        page: Automation,
        sub: "On: it's done and you're told afterwards. Off: it's written and waits for your yes.",
      },
      { id: "emails", label: "Emails", icon: Bell, page: Emails },
      {
        id: "connections",
        label: "Connections",
        icon: Plug,
        page: Connections,
      },
      {
        id: "team",
        label: "Team",
        icon: UsersRound,
        page: Team,
        sub: `Who can open ${business.name}, and what their role lets them do.`,
      },
      { id: "billing", label: "Billing", icon: CreditCard, page: Billing },
      {
        id: "danger",
        label: "Archive & delete",
        icon: Archive,
        page: Danger,
      },
    ],
  },
  {
    title: partner,
    sections: [
      {
        id: "clients",
        label: "Clients",
        icon: Handshake,
        page: Clients,
        sub: `Every organization ${partner} looks after.`,
      },
      {
        id: "whitelabel",
        label: "Whitelabel",
        icon: Paintbrush,
        page: Whitelabel,
        sub: "What your clients see instead of the app's own name and colour.",
      },
    ],
  },
  {
    title: "You",
    sections: [
      { id: "profile", label: "Profile", icon: UserRound, page: Profile },
      {
        id: "appearance",
        label: "Appearance",
        icon: Palette,
        page: Appearance,
      },
    ],
  },
];
const all = groups.flatMap((g) => g.sections);
/** Every section by name, for search. */
export const settingsSections = all.map((s) => ({ id: s.id, label: s.label }));

const shell =
  "mx-auto w-full max-w-[1180px] px-4 pt-6 pb-10 sm:px-8 lg:px-12 lg:pt-10";
const h1 =
  "font-serif text-[28px] leading-[1.1] tracking-[-0.02em] lg:text-[34px]";

export default function Settings() {
  const { section } = useParams();
  const found = all.find((s) => s.id === section);
  // Wide screens show the rail beside a section; on a phone /settings is the list itself.
  if (!found) {
    if (section || window.matchMedia("(min-width: 1024px)").matches)
      return <Navigate replace to="/settings/general" />;
    return <Menu />;
  }
  return (
    <div
      className={cn(
        shell,
        "grid gap-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-12",
      )}
    >
      <nav
        aria-label="Settings"
        className="hidden lg:sticky lg:top-10 lg:flex lg:flex-col lg:gap-6 lg:self-start"
      >
        {groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-px">
            <p className="truncate px-2 pb-1 text-[12px] font-medium text-subtle">
              {g.title}
            </p>
            {g.sections.map((s) => (
              <NavLink
                key={s.id}
                to={`/settings/${s.id}`}
                className={({ isActive }) =>
                  cn(
                    "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13.5px] transition-colors duration-150",
                    isActive
                      ? "bg-active font-medium text-fg"
                      : "text-muted hover:bg-hover hover:text-fg",
                  )
                }
              >
                <s.icon size={15} className="shrink-0" aria-hidden />
                {s.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="min-w-0">
        <Link
          to="/settings"
          className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg lg:hidden"
        >
          <ChevronLeft size={15} aria-hidden />
          Settings
        </Link>
        <h1 className={h1}>{found.label}</h1>
        {found.sub && (
          <p className="mt-1.5 max-w-[42rem] text-muted">{found.sub}</p>
        )}
        <div className="mt-6 space-y-4">
          <found.page />
        </div>
      </div>
    </div>
  );
}

function Menu() {
  return (
    <div className={shell}>
      <h1 className={cn(h1, "mb-6")}>Settings</h1>
      <nav aria-label="Settings" className="space-y-6">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 truncate px-1 text-[12.5px] font-medium text-muted">
              {g.title}
            </h2>
            <Card>
              <ul className="divide-y divide-line">
                {g.sections.map((s) => (
                  <li key={s.id}>
                    <Link
                      to={`/settings/${s.id}`}
                      className="flex h-12 items-center gap-3 px-4"
                    >
                      <s.icon size={17} className="text-muted" aria-hidden />
                      <span className="flex-1">{s.label}</span>
                      <ChevronRight
                        size={16}
                        className="text-subtle"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ))}
      </nav>
    </div>
  );
}

/** A small form in a card: fields, then Save with its result beside it. */
function SaveForm({
  children,
  label = "Save",
}: {
  children: ReactNode;
  label?: string;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <Card className="p-5">
      <form
        className="max-w-md space-y-4"
        onChange={() => setSaved(false)}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setSaved(true);
        }}
      >
        {children}
        <div className="flex items-center gap-3">
          <Button tone="ink" size="sm" type="submit">
            {label}
          </Button>
          {saved && (
            <span
              role="status"
              className="inline-flex items-center gap-1 text-[13px] text-good"
            >
              <Check size={14} aria-hidden /> Saved
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
    {children}
  </li>
);
const Two = ({ a, b }: { a: ReactNode; b?: ReactNode }) => (
  <span className="min-w-0 flex-1 basis-48">
    <span className="block font-medium">{a}</span>
    {b && <span className="block text-[13px] text-muted">{b}</span>}
  </span>
);

// ---------- The organization ----------

function General() {
  return (
    <SaveForm>
      <Field label="Name">
        <Input defaultValue={business.name} />
      </Field>
      <Field label="Time zone" hint="Reports and emails use it.">
        <Select defaultValue="America/Los_Angeles">
          <option value="America/Los_Angeles">
            Pacific Time (Los Angeles)
          </option>
          <option value="America/Denver">Mountain Time (Denver)</option>
          <option value="America/Chicago">Central Time (Chicago)</option>
          <option value="America/New_York">Eastern Time (New York)</option>
        </Select>
      </Field>
    </SaveForm>
  );
}

function Automation() {
  const s = useStore();
  // A switch is on when every playbook it stands for runs on its own.
  const isOn = (playbooks: string[]) => playbooks.every((id) => s.modes[id] === "auto");
  const flip = (playbooks: string[], on: boolean) =>
    set((st) => ({
      modes: {
        ...st.modes,
        ...Object.fromEntries(playbooks.map((id) => [id, on ? "auto" : "ask"])),
      },
    }));
  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          {says.map((x) => (
            <Row key={x.id}>
              <Two a={x.label} b={x.hint} />
              {x.locked ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-muted">
                  <Lock size={13} aria-hidden /> Always asks
                </span>
              ) : (
                <Toggle
                  checked={isOn(x.playbooks)}
                  onChange={(v) => flip(x.playbooks, v)}
                  label={x.label}
                />
              )}
            </Row>
          ))}
        </ul>
      </Card>
      <p className="text-[13px] text-muted">
        For finer control,{" "}
        <Link
          to="/settings/playbooks"
          className="underline decoration-line-strong underline-offset-4 hover:text-fg"
        >
          set each playbook
        </Link>
        .
      </p>
    </>
  );
}

function Emails() {
  const s = useStore();
  return (
    <Card>
      <ul className="divide-y divide-line">
        <Row>
          <Two
            a="When something waits for your yes"
            b="At most one email a day."
          />
          <Toggle
            checked={s.notify}
            onChange={(v) => set({ notify: v })}
            label="Email when something waits for your yes"
          />
        </Row>
        <Row>
          <Two a="Monthly report" b="On the 1st, to everyone on the team." />
          <Toggle
            checked={s.monthlyEmail}
            onChange={(v) => set({ monthlyEmail: v })}
            label="Monthly report by email"
          />
        </Row>
      </ul>
    </Card>
  );
}

function Connections() {
  const s = useStore();
  return (
    <Card>
      <ul className="divide-y divide-line">
        {connections.map((c) => (
          <Row key={c.id}>
            <Two a={c.name} b={c.gives} />
            {s.connected[c.id] ? (
              <>
                <span className="inline-flex items-center gap-1 text-[13px] text-good">
                  <Check size={14} aria-hidden /> Connected
                </span>
                <Button
                  tone="ghost"
                  size="sm"
                  onClick={() =>
                    set({ connected: { ...s.connected, [c.id]: false } })
                  }
                >
                  Disconnect
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                onClick={() =>
                  set({ connected: { ...s.connected, [c.id]: true } })
                }
              >
                Connect
              </Button>
            )}
          </Row>
        ))}
      </ul>
    </Card>
  );
}

const roles = [
  { id: "owner", name: "Owner", can: "Everything, including billing." },
  { id: "manager", name: "Manager", can: "Everything except billing." },
  { id: "editor", name: "Editor", can: "Approves and edits drafts." },
  { id: "viewer", name: "Viewer", can: "Reads results. Changes nothing." },
];
const people = [
  {
    id: "dana",
    name: "Dana Whitfield",
    email: "dana@harborheating.com",
    role: "owner",
    you: true,
  },
  {
    id: "luis",
    name: "Luis Ortega",
    email: "luis@tidelinemarketing.com",
    role: "manager",
  },
  {
    id: "mei",
    name: "Mei Tanaka",
    email: "mei@harborheating.com",
    role: "viewer",
  },
];

function RoleSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <Select
      size="sm"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-28"
    >
      {roles.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </Select>
  );
}

function Team() {
  const s = useStore();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          {people.map((m) => (
            <Row key={m.id}>
              <Two a={m.name} b={m.email} />
              {m.you ? (
                <span className="text-[13px] text-muted">Owner · You</span>
              ) : (
                <RoleSelect
                  label={`${m.name}'s role`}
                  value={s.roles[m.id] ?? m.role}
                  onChange={(v) => set({ roles: { ...s.roles, [m.id]: v } })}
                />
              )}
            </Row>
          ))}
          {s.invited.map((i) => (
            <Row key={i.email}>
              <Two
                a={i.email}
                b={`${roles.find((r) => r.id === i.role)!.name} · Invite sent, good for 7 days`}
              />
              <Badge tone="warn">Invited</Badge>
              <Button
                tone="ghost"
                size="sm"
                onClick={() =>
                  set({
                    invited: s.invited.filter((x) => x.email !== i.email),
                  })
                }
              >
                Cancel
              </Button>
            </Row>
          ))}
        </ul>
      </Card>

      <Card>
        <CardTitle>Invite someone</CardTitle>
        <form
          className="flex flex-wrap items-start gap-2 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.includes("@")) return;
            set({ invited: [...s.invited, { email: email.trim(), role }] });
            setEmail("");
          }}
        >
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email"
            placeholder="name@example.com"
            size="sm"
            className="min-w-0 flex-1 basis-56"
          />
          <RoleSelect label="Role" value={role} onChange={setRole} />
          <Button tone="ink" size="sm" type="submit">
            Send invite
          </Button>
          <p className="basis-full text-[13px] text-muted">
            {roles.find((r) => r.id === role)!.name}:{" "}
            {roles.find((r) => r.id === role)!.can}
          </p>
        </form>
      </Card>
    </>
  );
}

const plans = [
  {
    id: "starter",
    name: "Starter",
    price: 79,
    gives: "1 location, 20 keywords, 5 questions",
  },
  {
    id: "growth",
    name: "Growth",
    price: 149,
    gives: "1 location, 50 keywords, 10 questions",
  },
  {
    id: "pro",
    name: "Pro",
    price: 299,
    gives: "5 locations, 200 keywords, 40 questions",
  },
];

function Billing() {
  const [plan, setPlan] = useState("growth");
  const current = plans.find((p) => p.id === plan)!;
  return (
    <>
      <Card>
        <CardTitle right={<Badge tone="good">Paid</Badge>}>Your plan</CardTitle>
        <div className="p-5">
          <p className="num font-serif text-[30px] leading-none">
            ${current.price}
            <span className="font-sans text-[13px] text-muted"> a month</span>
          </p>
          <p className="mt-2">
            {current.name}: {current.gives}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Next invoice January 1, to the Visa ending 4242.
          </p>
        </div>
      </Card>
      <Card>
        <ul className="divide-y divide-line">
          {plans.map((p) => (
            <Row key={p.id}>
              <Two a={p.name} b={p.gives} />
              <span className="num text-[13.5px]">${p.price}</span>
              {p.id === plan ? (
                <span className="w-20 text-right text-[13px] text-muted">
                  Current
                </span>
              ) : (
                <Button
                  size="sm"
                  className="w-20"
                  onClick={() => setPlan(p.id)}
                >
                  Choose
                </Button>
              )}
            </Row>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Danger() {
  const [sure, setSure] = useState(false);
  const [archived, setArchived] = useState(false);
  return (
    <Card>
      <ul className="divide-y divide-line">
        <Row>
          <Two
            a={archived ? "Archived" : "Archive this organization"}
            b={
              archived
                ? "Hidden from everyone. All work has stopped."
                : "Hides it from everyone and stops all work. It can be undone."
            }
          />
          {archived ? (
            <Button
              size="sm"
              onClick={() => {
                setArchived(false);
                setSure(false);
              }}
            >
              Restore
            </Button>
          ) : sure ? (
            <>
              <Button tone="ghost" size="sm" onClick={() => setSure(false)}>
                Keep it
              </Button>
              <Button size="sm" onClick={() => setArchived(true)}>
                Yes, archive
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => setSure(true)}>
              Archive
            </Button>
          )}
        </Row>
        <Row>
          <Two
            a="Delete"
            b="Removes everything for good. Only an archived organization can be deleted."
          />
          <Button size="sm" disabled={!archived} className="text-bad">
            Delete
          </Button>
        </Row>
      </ul>
    </Card>
  );
}

// ---------- The partner ----------

const clients = [
  { name: business.name, where: "Tacoma, WA", waiting: 6, open: true },
  { name: "Cedar Family Dental", where: "Olympia, WA", waiting: 2 },
  { name: "Rainshadow Roofing", where: "Bremerton, WA", waiting: 0 },
];

function Clients() {
  const s = useStore();
  const [name, setName] = useState("");
  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          {clients.map((c) => (
            <Row key={c.name}>
              <Two a={c.name} b={c.where} />
              <span
                className={cn(
                  "text-[13px]",
                  c.waiting ? "font-medium text-accent" : "text-muted",
                )}
              >
                {c.waiting ? `${c.waiting} to approve` : "Nothing waiting"}
              </span>
              {c.open ? (
                <span className="w-16 text-right text-[13px] text-muted">
                  Open now
                </span>
              ) : (
                <Button size="sm" className="w-16">
                  Open
                </Button>
              )}
            </Row>
          ))}
          {s.clients.map((c) => (
            <Row key={c}>
              <Two a={c} b="Setup not started" />
              <Button size="sm">Start setup</Button>
            </Row>
          ))}
        </ul>
      </Card>
      <Card>
        <CardTitle>New organization</CardTitle>
        <form
          className="flex gap-2 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            set({ clients: [...s.clients, name.trim()] });
            setName("");
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Organization name"
            placeholder="Business name"
            size="sm"
            className="min-w-0 flex-1"
          />
          <Button tone="ink" size="sm" type="submit" disabled={!name.trim()}>
            Add
          </Button>
        </form>
      </Card>
    </>
  );
}

function Whitelabel() {
  const [colour, setColour] = useState("#db2777");
  return (
    <SaveForm>
      <Field label="Name">
        <Input defaultValue={partner} />
      </Field>
      <Field label="Assistant's name" hint="Who the chat says it is.">
        <Input defaultValue="Tide" />
      </Field>
      <Field label="Accent colour">
        <span className="flex items-center gap-2">
          <input
            type="color"
            value={colour}
            onChange={(e) => setColour(e.target.value)}
            aria-label="Pick the accent colour"
            className="size-9 shrink-0 cursor-pointer rounded-lg border border-line bg-surface p-1"
          />
          <Input
            value={colour}
            onChange={(e) => setColour(e.target.value)}
            aria-label="Accent colour as hex"
            className="num"
          />
        </span>
      </Field>
      <LogoField />
    </SaveForm>
  );
}

// ---------- You ----------

function Profile() {
  const photo = useImages("avatar");
  return (
    <SaveForm>
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-bg font-serif text-[24px]">
          {photo.one ? (
            <img src={photo.one} alt="" className="size-full object-cover" />
          ) : (
            "D"
          )}
        </span>
        <span>
          <Pick onPick={photo.add}>
            {photo.one ? "Change photo" : "Upload photo"}
          </Pick>
          <span className="mt-1 block text-[12px] text-subtle">
            Teammates see it beside your name.
          </span>
        </span>
      </div>
      <Field label="Name">
        <Input defaultValue="Dana Whitfield" />
      </Field>
      <Field label="Email" hint="What you sign in with.">
        <Input type="email" defaultValue="dana@harborheating.com" />
      </Field>
    </SaveForm>
  );
}

function Appearance() {
  const mode = useThemeMode();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
      <Two a="Theme" b="Saved on this device." />
      <Segmented<ThemeMode>
        label="Theme"
        value={mode}
        onChange={setThemeMode}
        options={[
          { id: "light", label: "Light" },
          { id: "dark", label: "Dark" },
          { id: "system", label: "System" },
        ]}
      />
    </Card>
  );
}

function LogoField() {
  const logo = useImages("partner-logo");
  return (
    <div>
      <span className="mb-1.5 block text-[12.5px] font-medium text-muted">
        Logo
      </span>
      <span className="flex items-center gap-3">
        <span className="grid h-10 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-bg text-[12px] text-subtle">
          {logo.one ? (
            <img src={logo.one} alt="" className="size-full object-contain" />
          ) : (
            "None"
          )}
        </span>
        <Pick onPick={logo.add}>
          {logo.one ? "Change logo" : "Upload logo"}
        </Pick>
      </span>
    </div>
  );
}
