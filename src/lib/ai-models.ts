/**
 * AI Model Registry — OpenClaw-compatible provider/model format.
 * Designed for extensibility: add anthropic, openai, etc. by extending providers.
 *
 * Format: provider/model (e.g., google/gemini-2.5-flash)
 */

export type ModelTier = "pro" | "flash" | "flash-lite";

export interface ModelDef {
  /** Model ID used in API (e.g., gemini-2.5-flash) */
  id: string;
  /** Display name (e.g., "Gemini 2.5 Flash") */
  name: string;
  /** Provider ID (e.g., google) */
  providerId: string;
  /** Full provider/model ref for OpenClaw */
  providerModel: string;
  /** Max input tokens */
  inputLimit: number;
  /** Max output tokens */
  outputLimit: number;
  /** Tier for UI badges */
  tier: ModelTier;
  /** Short description */
  description?: string;
}

export interface ProviderDef {
  id: string;
  name: string;
  models: ModelDef[];
}

/** Default model when none specified */
export const DEFAULT_MODEL = "google/gemini-2.5-flash";

/** Image generation model — used automatically for image requests, NOT user-selectable */
export const IMAGE_MODEL = "google/gemini-2.5-flash-image";

/** Gemini TEXT models — user selects one for chat. Image model is automatic. */
const GEMINI_TEXT_MODELS: ModelDef[] = [
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    providerId: "google",
    providerModel: "google/gemini-2.5-pro",
    inputLimit: 1_048_576,
    outputLimit: 65_536,
    tier: "pro",
    description: "Best reasoning, complex tasks",
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    providerId: "google",
    providerModel: "google/gemini-2.5-flash",
    inputLimit: 1_048_576,
    outputLimit: 65_536,
    tier: "flash",
    description: "Balance of speed & quality",
  },
  {
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash-Lite",
    providerId: "google",
    providerModel: "google/gemini-2.5-flash-lite",
    inputLimit: 1_048_576,
    outputLimit: 65_536,
    tier: "flash-lite",
    description: "Cost-efficient, high throughput",
  },
];

/** All Gemini models (text + image) for lookup — image model not in user dropdown */
const GEMINI_MODELS: ModelDef[] = [
  ...GEMINI_TEXT_MODELS,
  {
    id: "gemini-2.5-flash-image",
    name: "Nano Banana (Image Gen)",
    providerId: "google",
    providerModel: IMAGE_MODEL,
    inputLimit: 1_048_576,
    outputLimit: 65_536,
    tier: "flash",
    description: "Image generation (auto-used for image requests)",
  },
];

const PROVIDERS: ProviderDef[] = [
  {
    id: "google",
    name: "Google Gemini",
    models: GEMINI_MODELS,
  },
];

/** All models as a flat list for lookup */
const ALL_MODELS = PROVIDERS.flatMap((p) => p.models);

/** Map provider/model -> ModelDef */
const MODEL_MAP = new Map<string, ModelDef>(
  ALL_MODELS.map((m) => [m.providerModel, m])
);

/**
 * Get model definition by provider/model string.
 * Returns null if not found.
 */
export function getModelByProviderModel(providerModel: string): ModelDef | null {
  const normalized = providerModel.toLowerCase().trim();
  return MODEL_MAP.get(normalized) ?? null;
}

/**
 * Get models for a provider (e.g., "google").
 */
export function getModelsForProvider(providerId: string): ModelDef[] {
  const provider = PROVIDERS.find((p) => p.id === providerId);
  return provider?.models ?? [];
}

/**
 * Get TEXT models only for a provider — excludes image generation model.
 * Use this for the model selector dropdown; image model is auto-used for image requests.
 */
export function getTextModelsForProvider(providerId: string): ModelDef[] {
  if (providerId === "google") return GEMINI_TEXT_MODELS;
  return getModelsForProvider(providerId).filter(
    (m) => m.providerModel !== IMAGE_MODEL
  );
}

/**
 * Get all providers (for future multi-provider UI).
 */
export function getProviders(): ProviderDef[] {
  return PROVIDERS;
}

/**
 * Validate that a provider/model string is in the registry.
 */
export function isValidModel(providerModel: string): boolean {
  return getModelByProviderModel(providerModel) !== null;
}

/**
 * Get a display-friendly name for a provider/model (e.g. "Gemini 2.5 Flash").
 */
export function getModelDisplayName(providerModel: string): string {
  const def = getModelByProviderModel(providerModel);
  return def?.name ?? providerModel ?? "Unknown";
}

/**
 * Parse provider/model into [provider, modelId] for API calls.
 * e.g. "google/gemini-2.5-flash" -> ["google", "gemini-2.5-flash"]
 */
export function parseProviderModel(providerModel: string): {
  provider: string;
  modelId: string;
} | null {
  const def = getModelByProviderModel(providerModel);
  if (!def) return null;
  return { provider: def.providerId, modelId: def.id };
}
