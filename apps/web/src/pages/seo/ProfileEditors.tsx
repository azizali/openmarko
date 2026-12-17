// Editing the linked Google Business Profile from the Google profile page: the main category, more categories,
// description, services, website and phone, each in a drawer of its own (the hours have theirs, Hours.tsx). Saving
// publishes at once under the business's name, so each drawer says so; the server checks every value again
// (modules/seo/src/profile/details.ts). The description and the services can be drafted by a model: a draft only fills
// the form, and nothing is saved until the member presses Save.
import { useState, type FormEvent } from "react";
import { Plus, Sparkles, X } from "lucide-react";
import { Button, Callout, Drawer, Field, FormFooter, Input, Textarea } from "../../components/ui";
import { Feedback, useFeedback, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { locationApi, type ProfileView } from "./api";
import { CategoriesField } from "./fields";
import { useSeo } from "./Seo";

export type EditField = "category" | "more_categories" | "description" | "services" | "website" | "phone";

type Change = {
  primaryCategory?: string;
  additionalCategories?: string[];
  description?: string;
  services?: { label: string; description: string }[];
  website?: string;
  phone?: string;
};

/** Google's own limits, as the server checks them. */
const MAX = { description: 750, serviceDescription: 300, serviceName: 140, moreCategories: 9 };

const titles: Record<EditField, string> = {
  category: "Main category",
  more_categories: "More categories",
  description: "Description",
  services: "Services",
  website: "Website",
  phone: "Phone number",
};

/** Saves one change to Google, saying what went wrong beside the button, and reloads the page when it's done. */
function useSave(onSaved: () => Promise<void>) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const fb = useFeedback(true);
  const [busy, setBusy] = useState(false);
  const save = async (change: Change) => {
    setBusy(true);
    const r = await locationApi(orgId, location.id).profile.details.put(change);
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), "Could not save");
    toast.success(`${Object.keys(change).length > 1 ? "Changes" : "Change"} saved to Google`);
    await onSaved();
  };
  return { busy, fb, save };
}

/** A model's (or the plain) draft of the description or the services, and who wrote it. */
function useSuggest(fb: ReturnType<typeof useFeedback>) {
  const { orgId, location } = useSeo();
  const [busy, setBusy] = useState(false);
  const [by, setBy] = useState<"model" | "template" | null>(null);
  const ask = async <F extends "description" | "services">(field: F) => {
    setBusy(true);
    const r = await locationApi(orgId, location.id).profile.suggest.post({ field });
    setBusy(false);
    if (r.error) return void fb.fail(messageOf(r.error), "Could not draft");
    setBy(r.data.by);
    fb.clear();
    return r.data;
  };
  return { busy, by, ask };
}

const SuggestNote = ({ by }: { by: "model" | "template" | null }) =>
  by && (
    <Callout>
      {by === "model"
        ? "Drafted by AI from what we know about the business. Read it, change anything that isn't right, then save."
        : "No AI model is set up, so this is a plain draft from what the business entered. Change it, then save."}
    </Callout>
  );

const SuggestButton = ({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: string }) => (
  <Button type="button" size="sm" icon={<Sparkles size={13} />} disabled={busy} onClick={onClick}>
    {busy ? "Drafting…" : children}
  </Button>
);

/** One drawer around a form: the title, Feedback beside Save, and what saving does. */
function Shell({
  title,
  onClose,
  onSubmit,
  busy,
  disabled,
  fb,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  busy: boolean;
  disabled?: boolean;
  fb: ReturnType<typeof useFeedback>;
  children: React.ReactNode;
}) {
  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      width={560}
      onSubmit={onSubmit}
      feedback={<Feedback {...fb.props} />}
      footer={<FormFooter action={busy ? "Saving…" : "Save to Google"} onCancel={onClose} disabled={busy || disabled} />}
    >
      <div className="space-y-4">
        {children}
        <p className="text-[12.5px] text-muted">Saving puts this on your Google Business Profile at once.</p>
      </div>
    </Drawer>
  );
}

export function EditDrawer({
  field,
  profile,
  onClose,
  onSaved,
}: {
  field: EditField;
  profile: ProfileView;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const props = { profile, onClose, onSaved };
  switch (field) {
    case "category":
      return <MainCategory {...props} />;
    case "more_categories":
      return <MoreCategories {...props} />;
    case "description":
      return <DescriptionEditor {...props} />;
    case "services":
      return <ServicesEditor {...props} />;
    case "website":
      return <TextEditor {...props} field="website" />;
    case "phone":
      return <TextEditor {...props} field="phone" />;
  }
}

type P = { profile: ProfileView; onClose: () => void; onSaved: () => Promise<void> };

function MainCategory({ profile, onClose, onSaved }: P) {
  const { orgId } = useSeo();
  const { busy, fb, save } = useSave(onSaved);
  const [value, setValue] = useState(profile.primaryCategory ?? "");
  const changed = !!value && value !== profile.primaryCategory;
  return (
    <Shell
      title={titles.category}
      onClose={onClose}
      busy={busy}
      disabled={!changed}
      fb={fb}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ primaryCategory: value });
      }}
    >
      <CategoriesField
        orgId={orgId}
        label="Main category"
        hint="The one that best describes what the business is. Choose the new one from the list; it replaces the current one."
        value={value ? [value] : []}
        onChange={(v) => setValue(v.at(-1) ?? "")}
        single
      />
      <Callout>
        Changing the main category can change which searches you show for and where you rank, so only change it if it's wrong. Google may
        review the change, which can take a while, and for some kinds of business it may ask you to verify the business again.
      </Callout>
    </Shell>
  );
}

function MoreCategories({ profile, onClose, onSaved }: P) {
  const { orgId } = useSeo();
  const { busy, fb, save } = useSave(onSaved);
  const [value, setValue] = useState(profile.additionalCategories);
  return (
    <Shell
      title={titles.more_categories}
      onClose={onClose}
      busy={busy}
      disabled={value.length > MAX.moreCategories}
      fb={fb}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ additionalCategories: value });
      }}
    >
      <CategoriesField
        orgId={orgId}
        label="More categories"
        hint={`Other things the business is, up to ${MAX.moreCategories}. They let it show for related searches its main category doesn't cover.`}
        value={value}
        onChange={setValue}
        max={MAX.moreCategories}
      />
    </Shell>
  );
}

function DescriptionEditor({ profile, onClose, onSaved }: P) {
  const { busy, fb, save } = useSave(onSaved);
  const suggest = useSuggest(fb);
  const [text, setText] = useState(profile.description ?? "");
  const draft = async () => {
    const r = await suggest.ask("description");
    if (r?.field === "description") setText(r.text);
  };
  return (
    <Shell
      title={titles.description}
      onClose={onClose}
      busy={busy}
      disabled={!text.trim() || text.length > MAX.description}
      fb={fb}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ description: text });
      }}
    >
      <Field label="Description" hint="What the business does, which services, and where, in the words customers search with. No links.">
        <Textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="mt-1 flex items-center justify-between text-[12.5px] text-muted">
          <SuggestButton busy={suggest.busy} onClick={() => void draft()}>
            {text.trim() ? "Rewrite with AI" : "Write with AI"}
          </SuggestButton>
          <span className={text.length > MAX.description ? "text-bad" : undefined}>
            {text.length} of {MAX.description}
          </span>
        </div>
      </Field>
      <SuggestNote by={suggest.by} />
    </Shell>
  );
}

function ServicesEditor({ profile, onClose, onSaved }: P) {
  const { busy, fb, save } = useSave(onSaved);
  const suggest = useSuggest(fb);
  const [items, setItems] = useState(profile.services);
  const set = (i: number, patch: Partial<(typeof items)[number]>) => setItems(items.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const draft = async () => {
    const r = await suggest.ask("services");
    if (r?.field === "services") setItems(r.services);
  };
  const invalid = items.some((s) => s.label.trim().length < 2 || s.description.length > MAX.serviceDescription);
  return (
    <Shell
      title={titles.services}
      onClose={onClose}
      busy={busy}
      disabled={invalid}
      fb={fb}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ services: items.map((s) => ({ label: s.label.trim(), description: s.description.trim() })) });
      }}
    >
      <p className="text-[13px] text-muted">
        Each service, with a short description that names it and the city, is what Google matches a search for that service to. Google's own
        service types on the profile are left as they are.
      </p>
      <ul className="space-y-3">
        {items.map((s, i) => (
          <li key={i} className="rounded-lg border border-line p-3">
            <div className="flex items-start gap-2">
              <Input
                aria-label="Service name"
                maxLength={MAX.serviceName}
                placeholder="Teeth whitening"
                value={s.label}
                onChange={(e) => set(i, { label: e.target.value })}
              />
              <button
                type="button"
                aria-label={`Remove ${s.label || "this service"}`}
                onClick={() => setItems(items.filter((_, j) => j !== i))}
                className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg"
              >
                <X size={14} />
              </button>
            </div>
            <Textarea
              aria-label="Service description"
              rows={2}
              className="mt-2"
              placeholder="What it is, and where."
              value={s.description}
              onChange={(e) => set(i, { description: e.target.value })}
            />
            <div
              className={
                s.description.length > MAX.serviceDescription
                  ? "mt-1 text-right text-[12px] text-bad"
                  : "mt-1 text-right text-[12px] text-muted"
              }
            >
              {s.description.length} of {MAX.serviceDescription}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" icon={<Plus size={13} />} onClick={() => setItems([...items, { label: "", description: "" }])}>
          Add a service
        </Button>
        <SuggestButton busy={suggest.busy} onClick={() => void draft()}>
          {items.length ? "Improve with AI" : "Suggest with AI"}
        </SuggestButton>
      </div>
      <SuggestNote by={suggest.by} />
    </Shell>
  );
}

const textFields = {
  website: {
    label: "Website",
    hint: "Where customers go from your profile. Use the business's own site.",
    placeholder: "https://example.com",
    type: "text",
  },
  phone: {
    label: "Phone number",
    hint: "The main number customers call. Other numbers on the profile are kept.",
    placeholder: "(512) 555-0100",
    type: "tel",
  },
} as const;

function TextEditor({ profile, onClose, onSaved, field }: P & { field: "website" | "phone" }) {
  const { busy, fb, save } = useSave(onSaved);
  const f = textFields[field];
  const [value, setValue] = useState(profile[field] ?? "");
  return (
    <Shell
      title={titles[field]}
      onClose={onClose}
      busy={busy}
      disabled={!value.trim() || value.trim() === profile[field]}
      fb={fb}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ [field]: value.trim() });
      }}
    >
      <Field label={f.label} hint={f.hint}>
        <Input type={f.type} placeholder={f.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
    </Shell>
  );
}
