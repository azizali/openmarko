// What a module asks of the models, without importing the ai module (which may be off): one question in, one answer out,
// metered to the Organization's Plan like a chat message.
import type { AppContext } from "./module";

export type TextModel = {
  /**
   * Asks the app's default model (or the Organization's own key for it) and returns its answer. Throws when no model is
   * set up, or the Plan's allowance is used up, so a caller with a plain-words fallback can use it.
   */
  complete(input: { organizationId: string; system: string; prompt: string; maxOutputTokens?: number }): Promise<string>;
};

/** The models in this process, or null when the ai module is off. */
export const textModelOf = (ctx: AppContext): TextModel | null => ctx.textModel ?? null;
