import { ChromeBuiltInAiAvailability, getChromeBuiltInAiAvailability } from "./chromeBuiltInAi";

export type ResolvedAiProvider =
    | { kind: "byok"; apiKey: string }
    | { kind: "premium"; email: string }
    | { kind: "chrome"; availability: "available" }
    | {
          kind: "none";
          chromeAvailability: ChromeBuiltInAiAvailability;
          reason: "downloadable" | "downloading" | "unavailable" | "disabled";
      };

export interface ResolveAiProviderParams {
    isPremium: boolean;
    userEmail?: string | null;
    geminiApiKey?: string;
    useChromeBuiltInAi?: boolean;
}

/**
 * Resolves which AI backend should handle a request:
 * 1. User's own Gemini API key (BYOK), unless signed in with an active Sharp Tabs AI plan
 * 2. Active Sharp Tabs AI plan (cloud proxy)
 * 3. Chrome's built-in on-device AI (automatically when enabled and ready)
 */
export async function resolveAiProvider({
    isPremium,
    userEmail,
    geminiApiKey,
    useChromeBuiltInAi = true,
}: ResolveAiProviderParams): Promise<ResolvedAiProvider> {
    const normalizedGeminiApiKey = geminiApiKey?.trim();
    const hasOwnApiKey = Boolean(normalizedGeminiApiKey);
    const shouldUseDirectByok = hasOwnApiKey && (!isPremium || !userEmail);

    if (shouldUseDirectByok && normalizedGeminiApiKey) {
        return { kind: "byok", apiKey: normalizedGeminiApiKey };
    }

    if (isPremium && userEmail) {
        return { kind: "premium", email: userEmail };
    }

    const chromeAvailability = await getChromeBuiltInAiAvailability();
    if (!useChromeBuiltInAi) {
        return { kind: "none", chromeAvailability, reason: "disabled" };
    }

    if (chromeAvailability === "available") {
        return { kind: "chrome", availability: "available" };
    }

    return {
        kind: "none",
        chromeAvailability,
        reason: chromeAvailability,
    };
}

export function getUnavailableAiMessage(
    featureName: string,
    provider: Extract<ResolvedAiProvider, { kind: "none" }>
): string {
    if (provider.reason === "downloadable") {
        return `${featureName} can use Chrome's built-in AI after a one-time download in Settings, or your own Gemini API key.`;
    }
    if (provider.reason === "downloading") {
        return `Chrome's built-in AI model is still downloading. Check progress in Settings or add a Gemini API key.`;
    }
    return `${featureName} needs Chrome's built-in AI, your own free Gemini API key, or the optional AI plan.`;
}
