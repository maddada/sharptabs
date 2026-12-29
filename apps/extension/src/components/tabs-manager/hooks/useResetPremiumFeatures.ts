import { Settings } from "@/types/Settings";

/**
 * Previously mutated AI toggle settings to `false` for users without a subscription or API key.
 * Keeping user toggles intact lets AI menu items stay discoverable (showing the setup toast on click),
 * avoids spurious modified markers in Settings, and ensures AI works immediately once a key is saved.
 * Individual AI actions still gate execution on `isPremium || hasOwnApiKey`.
 */
export function useResetPremiumFeatures(_loading: boolean, _isPremium: boolean, _settings: Settings) {
    // Intentionally a no-op: AI features remain gated at invocation time rather than mutating stored toggles.
}
