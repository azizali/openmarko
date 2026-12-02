import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Check, ChevronLeft, LoaderCircle, MapPin, Plus, Star, X } from "lucide-react";
import { cn } from "../components/ui";
import { LogoMark } from "../components/Logo";
import { AutopilotList } from "./Autopilot";
import { business, found, integrations } from "./data";
import { reset, set, useStore } from "./store";
import { Button, Card } from "./ui";

const stepNames = ["Find", "Review", "Connect", "Autopilot"];

export default function Start() {
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [scanning, setScanning] = useState(false);
  const navigate = useNavigate();
  useEffect(() => reset(), []);

  const launch = () => {
    set({ firstCheck: true });
    navigate("/next");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          {step > 0 && !scanning ? (
            <button
              onClick={() => setStep(step - 1)}
              aria-label="Back"
              className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover"
            >
              <ChevronLeft size={18} />
            </button>
          ) : (
            <LogoMark size={22} />
          )}
          <ol className="flex flex-1 items-center gap-1.5" aria-label="Setup steps">
            {stepNames.map((n, i) => (
              <li key={n} className="flex-1" aria-current={i === step ? "step" : undefined}>
                <span className={cn("block h-1 rounded-full", i <= step ? "bg-ink" : "bg-line")} />
                <span className={cn("mt-1 hidden text-[11.5px] sm:block", i === step ? "text-fg" : "text-subtle")}>{n}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-8 sm:px-6 sm:pt-12">
        {step === 0 && !scanning && <Find initial={params.get("site") ?? business.website} onFind={() => setScanning(true)} />}
        {scanning && (
          <Scan
            onDone={() => {
              setScanning(false);
              setStep(1);
            }}
          />
        )}
        {step === 1 && <Review />}
        {step === 2 && <Connect />}
        {step === 3 && (
          <div className="mx-auto max-w-xl">
            <h1 className="font-serif text-[28px] leading-tight sm:text-[34px]">What should Marko do on its own?</h1>
            <div className="mt-6">
              <AutopilotList />
            </div>
          </div>
        )}
      </div>

      {step > 0 && (
        <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6">
            <p className="hidden text-[13px] text-muted sm:block">
              {step === 1 && "16 keywords, 4 questions, 4 competitors"}
              {step === 2 && "Optional. You can connect later."}
              {step === 3 && "The first check takes about 5 minutes."}
            </p>
            <div className="flex flex-1 justify-end gap-2 sm:flex-none">
              {step === 2 && (
                <Button onClick={() => setStep(3)} className="flex-1 sm:flex-none">
                  Skip
                </Button>
              )}
              <Button tone="ink" onClick={() => (step === 3 ? launch() : setStep(step + 1))} className="flex-1 sm:flex-none">
                {step === 3 ? "Start first check" : step === 1 ? "Looks right" : "Continue"}
              </Button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

function Find({ initial, onFind }: { initial: string; onFind: () => void }) {
  const [q, setQ] = useState(initial);
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-serif text-[30px] leading-tight sm:text-[40px]">Find your business</h1>
      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          onFind();
        }}
      >
        <label htmlFor="find" className="text-[13px] font-medium">
          Website or Google business name
        </label>
        <input
          id="find"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          className="mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-4 text-[16px] outline-none focus:border-line-strong"
        />
        {q.trim().length > 1 && (
          <button
            type="submit"
            className="anim-fade mt-2 flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left hover:bg-hover"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-hover">
              <MapPin size={18} className="text-[var(--check-maps)]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{business.name}</span>
              <span className="block truncate text-[13px] text-muted">{business.address}</span>
            </span>
            <span className="num flex shrink-0 items-center gap-1 text-[13px] text-muted">
              <Star size={13} className="fill-current text-warn" aria-hidden />
              {business.rating}
            </span>
          </button>
        )}
        <Button tone="ink" type="submit" className="mt-6 h-12 w-full" disabled={q.trim().length < 2}>
          Find it
        </Button>
      </form>
    </div>
  );
}

const scanLines = [
  "Google profile",
  `${found.services.length} services`,
  `${found.cities.length} areas you serve`,
  `${found.competitors.length} competitors`,
  "16 keywords people search",
  "4 questions people ask AI",
];

function Scan({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= scanLines.length) {
      const t = window.setTimeout(onDone, 700);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setN(n + 1), 550);
    return () => window.clearTimeout(t);
  }, [n, onDone]);
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-serif text-[28px] leading-tight sm:text-[34px]">Looking at {business.website}</h1>
      <ul className="mt-8 space-y-3" aria-live="polite">
        {scanLines.map((l, i) => (
          <li key={l} className={cn("flex items-center gap-3 text-[15px] transition-opacity", i > n && "opacity-30")}>
            {i < n ? (
              <Check size={18} className="text-good" aria-hidden />
            ) : i === n ? (
              <LoaderCircle size={18} className="animate-spin text-muted" aria-hidden />
            ) : (
              <span className="size-[18px]" />
            )}
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Chips with remove, and a field to add one. */
function Chips({ initial, label }: { initial: string[]; label: string }) {
  const [items, setItems] = useState(initial);
  const [adding, setAdding] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((s) => (
        <span key={s} className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-bg pl-3 pr-1 text-[13px]">
          {s}
          <button
            onClick={() => setItems(items.filter((x) => x !== s))}
            aria-label={`Remove ${s}`}
            className="grid size-6 place-items-center rounded-full text-muted hover:bg-hover hover:text-fg"
          >
            <X size={13} />
          </button>
        </span>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (adding.trim()) setItems([...items, adding.trim()]);
          setAdding("");
        }}
        className="inline-flex h-8 items-center rounded-full border border-dashed border-line-strong pl-2.5 pr-1"
      >
        <Plus size={13} className="text-muted" aria-hidden />
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          aria-label={`Add ${label}`}
          placeholder="Add"
          className="w-20 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-muted focus:w-32"
        />
      </form>
    </div>
  );
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("p-4 sm:p-5", className)}>
      <h2 className="mb-3 font-medium">{title}</h2>
      {children}
    </Card>
  );
}

const trackTabs = [
  { id: "maps", label: "Maps" },
  { id: "search", label: "Search" },
  { id: "ai", label: "AI questions" },
] as const;

function Review() {
  const [rivals, setRivals] = useState(found.competitors);
  const [tab, setTab] = useState<(typeof trackTabs)[number]["id"]>("maps");
  const [off, setOff] = useState<Set<string>>(new Set());
  const toggle = (q: string) => setOff((s) => (s.has(q) ? new Set([...s].filter((x) => x !== q)) : new Set([...s, q])));

  return (
    <div>
      <h1 className="font-serif text-[28px] leading-tight sm:text-[34px]">Here's what we found</h1>
      <p className="mt-1 text-muted">Change anything that's off.</p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Business">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-hover">
                <MapPin size={18} className="text-[var(--check-maps)]" aria-hidden />
              </span>
              <div className="min-w-0 text-[13.5px]">
                <p className="font-medium">{business.name}</p>
                <p className="text-muted">
                  {business.category} · {business.address}
                </p>
                <p className="num text-muted">
                  {business.rating} stars, {business.reviews} reviews
                </p>
              </div>
            </div>
          </Section>
          <Section title="Services">
            <Chips initial={found.services} label="a service" />
          </Section>
          <Section title="Areas you serve">
            <Chips initial={found.cities} label="an area" />
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Competitors">
            <ul className="-my-1 divide-y divide-line">
              {rivals.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{r.name}</span>
                    <span className="num block text-[12.5px] text-muted">
                      {r.rating} stars, {r.reviews} reviews, {r.distance}
                    </span>
                  </span>
                  <button
                    onClick={() => setRivals(rivals.filter((x) => x.id !== r.id))}
                    aria-label={`Remove ${r.name}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <Button tone="line" size="sm" className="mt-2">
              <Plus size={14} aria-hidden /> Add competitor
            </Button>
          </Section>

          <Section title="What to track">
            <div role="tablist" className="mb-3 flex gap-1 rounded-lg bg-bg p-0.5">
              {trackTabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "h-8 flex-1 rounded-md text-[13px]",
                    tab === t.id ? "bg-surface font-medium shadow-card ring-1 ring-line" : "text-muted hover:text-fg",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <ul className="space-y-0.5">
              {found.keywords[tab].map((k) => (
                <li key={k.q}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-hover">
                    <input type="checkbox" checked={!off.has(k.q)} onChange={() => toggle(k.q)} className="size-4 accent-[var(--ink)]" />
                    <span className="min-w-0 flex-1 text-[13.5px]">{k.q}</span>
                    {k.vol > 0 && <span className="num shrink-0 text-[12.5px] text-muted">{k.vol.toLocaleString()}/mo</span>}
                  </label>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Connect() {
  const { connected } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const connect = (id: string) => {
    setBusy(id);
    window.setTimeout(() => {
      set((s) => ({ connected: { ...s.connected, [id]: true } }));
      setBusy(null);
    }, 800);
  };
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-serif text-[28px] leading-tight sm:text-[34px]">Connect Google</h1>
      <p className="mt-1 text-muted">Marko sees more and can do more.</p>
      <Card className="mt-6 divide-y divide-line">
        {integrations.map((i) => (
          <div key={i.id} className="flex items-center gap-3 p-4">
            <GoogleMark />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">{i.name}</span>
              <span className="block text-[13px] text-muted">{i.gives}</span>
            </span>
            {connected[i.id] ? (
              <span className="inline-flex items-center gap-1 text-[13px] text-good">
                <Check size={15} aria-hidden /> Connected
              </span>
            ) : (
              <Button tone="line" size="sm" onClick={() => connect(i.id)} disabled={busy === i.id}>
                {busy === i.id ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : null}
                Connect
              </Button>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

export function GoogleMark() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-white" aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5">
        <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.4-.2-2H12v3.9h5.9c-.3 1.4-1 2.5-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-7.9z" />
        <path
          fill="#34A853"
          d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8C3.9 20.5 7.7 23 12 23z"
        />
        <path fill="#FBBC05" d="M5.8 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V7H2.1C1.4 8.5 1 10.2 1 12s.4 3.5 1.1 5l3.7-2.8z" />
        <path
          fill="#EA4335"
          d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2C17.5 2.1 15 1 12 1 7.7 1 3.9 3.5 2.1 7l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"
        />
      </svg>
    </span>
  );
}
