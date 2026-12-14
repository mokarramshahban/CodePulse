import { ByokSettings } from "./types";

const STORAGE_KEY = "codepulse_byok_settings";

export const DEFAULT_SETTINGS: ByokSettings = {
  provider: "mock",
  apiKey: "",
  model: "",
  baseUrl: "",
  verified: false,
};

export function loadSettings(): ByokSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ByokSettings>;
    const validProviders = [
      "mock",
      "gemini",
      "openai",
      "anthropic",
      "openai_compatible",
    ];
    return {
      provider: validProviders.includes(parsed.provider ?? "")
        ? (parsed.provider as ByokSettings["provider"])
        : "mock",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
      verified: Boolean(parsed.verified),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ByokSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function clearSettings(): ByokSettings {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  return DEFAULT_SETTINGS;
}
