import { Check } from "lucide-react";
import { integrations } from "./data";
import { Page } from "./Page";
import { set, useStore } from "./store";
import { GoogleMark } from "./Start";
import { Button, Card } from "./ui";

export default function Connections() {
  const { connected } = useStore();
  return (
    <Page title="Connections">
      <Card className="divide-y divide-line">
        {integrations.map((i) => (
          <div key={i.id} className="flex items-center gap-3 p-4">
            <GoogleMark />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">{i.name}</span>
              <span className="block text-[13px] text-muted">{i.gives}</span>
            </span>
            {connected[i.id] ? (
              <button
                onClick={() => set((s) => ({ connected: { ...s.connected, [i.id]: false } }))}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-good hover:bg-hover"
                title="Disconnect"
              >
                <Check size={15} aria-hidden /> Connected
              </button>
            ) : (
              <Button tone="line" size="sm" onClick={() => set((s) => ({ connected: { ...s.connected, [i.id]: true } }))}>
                Connect
              </Button>
            )}
          </div>
        ))}
      </Card>
    </Page>
  );
}
