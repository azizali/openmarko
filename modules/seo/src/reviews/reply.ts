// What a reply to a review has to be, checked before it goes to Google under the business's name.

import { AppError } from "@app/kernel";

/** Google takes up to 4,096 bytes; this stays well inside it, whatever the characters. */
export const REPLY_MAX = 3000;

/** The reply as it will be sent: trimmed, and not empty or too long. */
export function checkReply(text: string): string {
  const reply = text.trim();
  if (!reply) throw new AppError(422, "invalid", "Write a reply first.");
  if (reply.length > REPLY_MAX)
    throw new AppError(422, "invalid", `A reply can be up to ${REPLY_MAX} characters. This one is ${reply.length}.`);
  return reply;
}
