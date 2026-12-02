// One question to a model and its answer, for modules that draft text (ctx.textModel; the kernel's `textModelOf`). It
// picks the model as a chat does (the app's default, with the Organization's own key first), checks the Plan's token
// allowance first, and records the tokens used, so a draft costs the same way a message does.
import { generateText } from "ai";
import { billingOf, type AppContext, type TextModel } from "@app/kernel";
import { LLM_COST_PER_1K_TOKENS_MICROS } from "@app/integrations";
import { ANSWER_ALLOWANCE, METER, tokensOf } from "./chat";
import { chooseModel } from "./models";

export const textModelFor = (ctx: AppContext): TextModel => ({
  complete: async ({ organizationId, system, prompt, maxOutputTokens }) => {
    const billing = billingOf(ctx);
    const chosen = await chooseModel(ctx, { organizationId });
    const byok = chosen.keyOrganizationId === organizationId;
    const sent = system.length + prompt.length;
    await billing.assertMeterAllowed(organizationId, METER, tokensOf(sent) + ANSWER_ALLOWANCE, { byok });
    const r = await generateText({
      model: chosen.model,
      system,
      prompt,
      maxOutputTokens: maxOutputTokens ?? chosen.settings.maxOutputTokens ?? 800,
      temperature: chosen.settings.temperature,
    });
    const used = r.usage.totalTokens ?? tokensOf(sent + r.text.length);
    const costMicros = Math.ceil((used * LLM_COST_PER_1K_TOKENS_MICROS) / 1000);
    await ctx.db.transaction((tx) =>
      billing.recordUsage(tx, {
        organizationId,
        meter: METER,
        quantity: used,
        costMicros: byok ? 0 : costMicros,
        provider: chosen.providerId,
        mode: chosen.mode,
        meta: { model: chosen.modelId, byok, for: "draft" },
      }),
    );
    return r.text.trim();
  },
});
