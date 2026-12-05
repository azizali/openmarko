import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Check, Lock } from "lucide-react";
import { cn, Toggle } from "../components/ui";
import { LogoMark } from "../components/Logo";
import { Chips } from "./Business";
import { business, connections, facts, playbooks, type Mode } from "./data";
import { reset, set } from "./store";
import { Button, Card } from "./ui";

const steps = [
  "Your business",
  "What was found",
  "Connect",
  "Your say",
  "Your plan",
];

const scan = [
  "Found your Google Business Profile: 4.8 stars, 212 reviews",
  "Read 38 pages of harborheating.com",
  "Found 6 services and 5 towns you serve",
  "Found 4 competitors ahead of you on the map",
  "Collected 42 searches and 10 questions customers ask",
];

// What may be done without asking, in an owner's words. Each switch sets the playbooks that do that work.
export const says: {
  id: string;
  label: string;
  hint: string;
  on: boolean;
  playbooks: string[];
  locked?: true;
}[] = [
  {
    id: "watch",
    label: "Keep watch on searches, AI answers and competitors",
    hint: "Nothing changes for customers.",
    on: true,
    playbooks: [
      "track-searches",
      "track-questions",
      "competitor-watch",
      "rank-drop",
    ],
  },
  {
    id: "replies",
    label: "Reply to 4 and 5 star reviews",
    hint: "Within the hour, in your voice.",
    on: true,
    playbooks: ["review-replies"],
  },
  {
    id: "posts",
    label: "Post to your Google profile every week",
    hint: "An offer, a tip or a finished job.",
    on: true,
    playbooks: ["google-posts"],
  },
  {
    id: "fixes",
    label: "Fix small things on your website",
    hint: "Broken links, missing titles, links between pages.",
    on: true,
    playbooks: ["fix-website", "internal-links", "nap"],
  },
  {
    id: "services",
    label: "Keep the services on your Google profile up to date",
    hint: "From the services you confirmed.",
    on: true,
    playbooks: ["profile-services"],
  },
  {
    id: "pages",
    label: "Publish new pages and articles to your website",
    hint: "Off: you read each one first.",
    on: false,
    playbooks: ["service-pages", "area-pages", "answer-articles", "faq"],
  },
  {
    id: "profile",
    label: "Change your profile's categories and description",
    hint: "Off: you see each change first.",
    on: false,
    playbooks: ["categories", "description"],
  },
  {
    id: "low",
    label: "Reply to 1, 2 and 3 star reviews",
    hint: "These always wait for you.",
    on: false,
    playbooks: [],
    locked: true,
  },
];

const plan = [
  {
    what: "Reply to 6 reviews that have no reply",
    when: "Tonight",
    say: "replies",
  },
  { what: "Fix 4 things on your website", when: "Tonight", say: "fixes" },
  {
    what: "Add 2 services missing from your Google profile",
    when: "Tomorrow",
    say: "services",
  },
  {
    what: "Write pages for 2 services that have none",
    when: "By Monday",
    say: "pages",
  },
  {
    what: "Write pages for 3 towns your website never mentions",
    when: "By Monday",
    say: "pages",
  },
  {
    what: "Add 2 categories your competitors list",
    when: "This week",
    say: "profile",
  },
  {
    what: "Start a Google post every Thursday",
    when: "Thursday",
    say: "posts",
  },
];

export default function Start() {
  const go = useNavigate();
  const [step, setStep] = useState(0);
  const [site, setSite] = useState(business.website);
  const [found, setFound] = useState(0);
  const [linked, setLinked] = useState<Record<string, boolean>>({});
  const [on, setOn] = useState(() =>
    Object.fromEntries(says.map((x) => [x.id, x.on])),
  );
  const scanning = step === 0 && found > 0;

  useEffect(() => {
    if (!scanning) return;
    if (found > scan.length) {
      setStep(1);
      return;
    }
    const t = setTimeout(() => setFound(found + 1), 650);
    return () => clearTimeout(t);
  }, [found, scanning]);

  const finish = () => {
    reset();
    const modes: Record<string, Mode> = Object.fromEntries(
      playbooks.map((p) => [p.id, p.mode]),
    );
    for (const x of says)
      for (const id of x.playbooks) modes[id] = on[x.id] ? "auto" : "ask";
    set({
      modes,
      connected: {
        gbp: !!linked.gbp,
        site: !!linked.site,
        gsc: !!linked.gsc,
        fb: !!linked.fb,
      },
    });
    go("/");
  };

  return (
    <div className="paper min-h-dvh bg-bg">
      <header className="mx-auto flex h-14 max-w-[1000px] items-center gap-2 px-4 sm:px-8">
        <LogoMark size={22} />
        <span className="font-medium">Setup</span>
        <span className="ml-auto text-[13px] text-muted lg:hidden">
          Step {step + 1} of {steps.length}
        </span>
      </header>

      <div className="mx-auto grid max-w-[1000px] gap-10 px-4 pt-6 pb-16 sm:px-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:pt-12">
        <ol className="hidden space-y-1 lg:block">
          {steps.map((label, i) => (
            <li
              key={label}
              className={cn(
                "flex items-center gap-2.5 py-1.5 text-[13.5px]",
                i === step ? "font-medium text-fg" : "text-muted",
              )}
            >
              <span
                className={cn(
                  "num grid size-6 place-items-center rounded-full border text-[12px]",
                  i < step
                    ? "border-ink bg-ink text-on-ink"
                    : i === step
                      ? "border-ink"
                      : "border-line-strong",
                )}
              >
                {i < step ? (
                  <Check size={12} strokeWidth={2.5} aria-hidden />
                ) : (
                  i + 1
                )}
              </span>
              {label}
            </li>
          ))}
        </ol>

        <div className="max-w-[620px]">
          {step === 0 && (
            <Screen
              title="What's your website?"
              sub="That's all that is needed to start. Everything else is found for you, and you correct what's wrong."
            >
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (site.trim() && !scanning) setFound(1);
                }}
              >
                <label htmlFor="site" className="sr-only">
                  Website or business name
                </label>
                <input
                  id="site"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="yourbusiness.com, or its name on Google"
                  className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[15px] outline-none placeholder:text-subtle focus:border-line-strong"
                />
                <Button
                  tone="ink"
                  className="h-11"
                  disabled={scanning || !site.trim()}
                >
                  {scanning ? "Looking…" : "Find my business"}
                </Button>
              </form>
              {scanning && (
                <ul className="mt-6 space-y-2.5" aria-live="polite">
                  {scan.slice(0, found).map((line) => (
                    <li key={line} className="anim-fade flex gap-2.5">
                      <Check
                        size={16}
                        className="mt-0.5 shrink-0 text-good"
                        aria-hidden
                      />
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </Screen>
          )}

          {step === 1 && (
            <Screen
              title="Is this right?"
              sub="Everything that's done for you starts from these. Remove what's wrong; you can add more later."
              next={() => setStep(2)}
              nextLabel="Looks right"
            >
              <Card>
                <Fact label="Business">
                  <p className="font-medium">{business.name}</p>
                  <p className="text-[13.5px] text-muted">
                    {business.address} · {business.phone}
                  </p>
                </Fact>
                <Fact label="Services">
                  <Chips items={facts.services} />
                </Fact>
                <Fact label="Towns you serve">
                  <Chips items={facts.areas} />
                </Fact>
                <Fact label="Competitors">
                  <ul className="space-y-1">
                    {facts.competitors.map((c) => (
                      <li key={c.name} className="flex justify-between gap-4">
                        {c.name}
                        <span className="num text-[13px] text-muted">
                          {c.rating} · {c.reviews} reviews
                        </span>
                      </li>
                    ))}
                  </ul>
                </Fact>
                <Fact label="Watching">
                  <p>
                    {facts.keywords} searches on Google and {facts.questions}{" "}
                    questions to AI assistants
                  </p>
                </Fact>
              </Card>
            </Screen>
          )}

          {step === 2 && (
            <Screen
              title="Connect what should be changed for you"
              sub="Without a connection the work is still written, and handed to you to put in place yourself."
              next={() => setStep(3)}
              nextLabel={
                Object.values(linked).some(Boolean)
                  ? "Continue"
                  : "Skip for now"
              }
              back={() => setStep(1)}
            >
              <Card>
                <ul className="divide-y divide-line">
                  {connections.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4"
                    >
                      <span className="min-w-0 flex-1 basis-56">
                        <span className="block font-medium">{c.name}</span>
                        <span className="text-[13px] text-muted">
                          {c.gives}
                        </span>
                      </span>
                      {linked[c.id] ? (
                        <span
                          className="inline-flex items-center gap-1 text-[13px] text-good"
                          role="status"
                        >
                          <Check size={14} aria-hidden /> Connected
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => setLinked({ ...linked, [c.id]: true })}
                        >
                          Connect
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </Screen>
          )}

          {step === 3 && (
            <Screen
              title="What may be done without asking you?"
              sub="On: it's done and you're told afterwards. Off: it's written and waits for your yes. The safe ones are on. You can change these any time."
              next={() => setStep(4)}
              nextLabel="Continue"
              back={() => setStep(2)}
            >
              <Card>
                <ul className="divide-y divide-line">
                  {says.map((x) => (
                    <li
                      key={x.id}
                      className="flex items-center gap-4 px-5 py-3.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{x.label}</span>
                        <span className="text-[13px] text-muted">{x.hint}</span>
                      </span>
                      {x.locked ? (
                        <span className="inline-flex items-center gap-1 text-[12.5px] text-muted">
                          <Lock size={13} aria-hidden /> Always asks
                        </span>
                      ) : (
                        <Toggle
                          checked={on[x.id]}
                          onChange={(v) => setOn({ ...on, [x.id]: v })}
                          label={x.label}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </Screen>
          )}

          {step === 4 && (
            <Screen
              title="Here is what will be done first"
              sub="Worked out from your services, your towns and what the 4 competitors ahead of you have that you don't."
              next={finish}
              nextLabel="Start"
              back={() => setStep(3)}
            >
              <Card>
                <ul className="divide-y divide-line">
                  {plan.map((p) => (
                    <li
                      key={p.what}
                      className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-3.5"
                    >
                      <span className="min-w-0 flex-1 basis-64 font-medium">
                        {p.what}
                      </span>
                      <span className="text-[13px] text-muted">
                        {p.when} · {on[p.say] ? "on its own" : "asks you first"}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
              <p className="mt-4 text-[13px] text-muted">
                After that, 20 playbooks keep running on their schedule. You'll get
                an email when something needs your yes.
              </p>
            </Screen>
          )}
        </div>
      </div>
    </div>
  );
}

function Screen({
  title,
  sub,
  children,
  next,
  nextLabel,
  back,
}: {
  title: string;
  sub: string;
  children: ReactNode;
  next?: () => void;
  nextLabel?: string;
  back?: () => void;
}) {
  return (
    <div>
      <h1 className="font-serif text-[28px] leading-[1.1] tracking-[-0.02em] text-balance lg:text-[34px]">
        {title}
      </h1>
      <p className="mt-2 mb-7 max-w-[36rem] text-muted">{sub}</p>
      {children}
      {next && (
        <div className="mt-7 flex gap-2">
          <Button tone="ink" onClick={next}>
            {nextLabel}
          </Button>
          {back && (
            <Button tone="ghost" onClick={back}>
              Back
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1.5 border-b border-line px-5 py-4 last:border-b-0 sm:grid-cols-[130px_minmax(0,1fr)]">
      <p className="text-[13px] text-muted sm:pt-1">{label}</p>
      <div>{children}</div>
    </div>
  );
}
