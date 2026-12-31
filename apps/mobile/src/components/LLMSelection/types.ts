/**
 * The shape of a chosen LLM provider + its config.
 *
 * It lives here rather than in the onboarding ModelSelection screen because it
 * is not an onboarding concept: the live Settings -> model preferences UI
 * (`UserSettings/AdvancedModelPreferences`) selects a provider with exactly the
 * same shape, and that screen must not reach into a retired onboarding folder.
 */
export interface ISelection {
  provider: string;
  config: Record<string, any>;
}
