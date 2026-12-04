// What can be confirmed about a done to-do, in one line: whether the change landed, as far as the app can see. It never
// says what a change did to rankings, calls or clicks; the Dashboard's charts mark the days changes went out instead
// (ADR 0050). The server works it out (modules/seo/src/todos/confirmed.ts).
import { cn } from "../../components/ui";
import type { Todo } from "./api";

type State = NonNullable<Todo["confirmed"]>["state"];

const tone: Record<State, string> = {
  yes: "text-good",
  partly: "text-warn",
  no: "text-warn",
  live: "text-muted",
  waiting: "text-muted",
  unchecked: "text-muted",
};

export function ConfirmedLine({ confirmed }: { confirmed: Todo["confirmed"] }) {
  if (!confirmed) return null;
  return <p className={cn("text-[12.5px]", tone[confirmed.state])}>{confirmed.text}</p>;
}
