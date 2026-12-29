import SettingsToggle from "@/components/settings/SettingsToggle";
import { Button } from "@/components/ui/button";
import { defaultSettings } from "@/stores/settingsStore";
import { Settings } from "@/types/Settings";
import {
    ChromeBuiltInAiAvailability,
    downloadChromeBuiltInAiModel,
    getChromeBuiltInAiAvailability,
} from "@/utils/ai/chromeBuiltInAi";
import { Download, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UpdateSetting, UpdateSettings } from "../types";

interface AiFeaturesSectionProps {
    settings: Settings;
    updateSetting: UpdateSetting;
    updateSettings: UpdateSettings;
    isPremium: boolean;
    debouncedUpdateAutoOrganizePrompt: (value: string) => void;
}

export const AiFeaturesSection = ({
    settings,
    updateSetting,
    updateSettings,
    isPremium,
    debouncedUpdateAutoOrganizePrompt,
}: AiFeaturesSectionProps) => {
    const hasOwnApiKey = Boolean(settings.geminiApiKey?.trim());
    const [chromeAiStatus, setChromeAiStatus] = useState<ChromeBuiltInAiAvailability | "checking">("checking");
    const [isDownloadingModel, setIsDownloadingModel] = useState(false);
    const [downloadPercent, setDownloadPercent] = useState<number | null>(null);

    const isChromeAiReady = settings.useChromeBuiltInAi && chromeAiStatus === "available";
    const hasAnyAiProvider = hasOwnApiKey || isPremium || isChromeAiReady;

    useEffect(() => {
        let cancelled = false;
        getChromeBuiltInAiAvailability().then((status) => {
            if (!cancelled) {
                setChromeAiStatus(status);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (chromeAiStatus !== "downloading" || isDownloadingModel) return;
        let cancelled = false;
        const interval = setInterval(() => {
            getChromeBuiltInAiAvailability().then((status) => {
                if (!cancelled) {
                    setChromeAiStatus(status);
                }
            });
        }, 3000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [chromeAiStatus, isDownloadingModel]);

    const handleApiKeyChange = (value: string) => {
        const hadKey = Boolean(settings.geminiApiKey?.trim());
        const nowHasKey = Boolean(value.trim());
        const allAiOff =
            !settings.aiAutoCleaner && !settings.aiAutoGroupNaming && !settings.aiPromptToOrganize && !settings.aiAutoOrganizeTabs;

        // If a user who upgraded from an earlier version had all AI switches forced off
        // while keyless, turn them back on automatically when they paste their key.
        if (!hadKey && nowHasKey && allAiOff) {
            updateSettings({
                geminiApiKey: value,
                aiAutoCleaner: true,
                aiAutoGroupNaming: true,
                aiPromptToOrganize: true,
                aiAutoOrganizeTabs: true,
            });
            return;
        }

        updateSetting("geminiApiKey", value);
    };

    const handleDownloadChromeAi = async () => {
        setIsDownloadingModel(true);
        setDownloadPercent(0);
        try {
            const nextStatus = await downloadChromeBuiltInAiModel((percent) => {
                setDownloadPercent(percent);
            });
            setChromeAiStatus(nextStatus);

            if (nextStatus === "available") {
                const allAiOff =
                    !settings.aiAutoCleaner &&
                    !settings.aiAutoGroupNaming &&
                    !settings.aiPromptToOrganize &&
                    !settings.aiAutoOrganizeTabs;
                if (allAiOff) {
                    updateSettings({
                        useChromeBuiltInAi: true,
                        aiAutoCleaner: true,
                        aiAutoGroupNaming: true,
                        aiPromptToOrganize: true,
                        aiAutoOrganizeTabs: true,
                    });
                } else if (!settings.useChromeBuiltInAi) {
                    updateSetting("useChromeBuiltInAi", true);
                }
                toast.success("Chrome's built-in AI model is ready.");
            } else {
                toast.info("Chrome AI download started. Status will update once Chrome finishes preparing the model.");
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : "Could not download Chrome's built-in AI model.";
            toast.error(message);
            const refreshed = await getChromeBuiltInAiAvailability();
            setChromeAiStatus(refreshed);
        } finally {
            setIsDownloadingModel(false);
            setDownloadPercent(null);
        }
    };

    const statusBadge = (() => {
        if (chromeAiStatus === "checking") {
            return { label: "Checking...", className: "bg-muted text-muted-foreground" };
        }
        if (chromeAiStatus === "available") {
            return { label: "Ready", className: "bg-green-500/15 text-green-700 dark:text-green-400" };
        }
        if (isDownloadingModel || chromeAiStatus === "downloading") {
            const pct = downloadPercent !== null ? ` ${downloadPercent}%` : "";
            return { label: `Downloading${pct}`, className: "bg-blue-500/15 text-blue-700 dark:text-blue-400" };
        }
        if (chromeAiStatus === "downloadable") {
            return { label: "Download available", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
        }
        return { label: "Not available here", className: "bg-muted text-muted-foreground" };
    })();

    return (
        <section id="ai-features" className="scroll-mt-24 rounded-2xl bg-muted/40 p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">AI Features</h2>
            <div className="mb-2 text-sm text-muted-foreground">
                AI features work with Chrome's built-in on-device AI (when ready on desktop Chrome), your own free Gemini API key, or the optional Sharp
                Tabs AI subscription. Every other feature is free and needs no account.
                <br />
                When using Chrome's built-in AI, your tabs stay completely on your device. When using a Gemini API key or AI plan, only tab titles, short
                URLs, and any prompt you type are sent to Gemini.
                <br />
                <br />
                <b>Nothing is logged or stored at all. Nothing is ever sent to the developer.</b>
                <br />
                You're always free to toggle off all AI features from here as they're completely optional.
            </div>

            <div className="relative mt-4 mb-4 rounded-lg border p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium">Chrome Built-in AI (On-Device)</div>
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadge.className}`}>
                        {statusBadge.label}
                    </span>
                </div>
                <div className="mt-1.5 text-sm text-muted-foreground">
                    {chromeAiStatus === "available"
                        ? hasOwnApiKey || isPremium
                            ? "Ready on this device. Your Gemini API key or AI plan is used first; Chrome's built-in AI is ready as a free on-device fallback."
                            : "Ready on this device. AI features run locally in Chrome without an API key or account."
                        : chromeAiStatus === "downloadable"
                          ? "Supported on this browser. Download Chrome's on-device model once to use AI features locally without an API key."
                          : chromeAiStatus === "downloading" || isDownloadingModel
                            ? "Chrome is downloading the on-device AI model in the background. It will be ready as soon as the download completes."
                            : chromeAiStatus === "checking"
                              ? "Checking whether this browser supports Chrome's built-in AI model..."
                              : "Not available in this browser or device (requires desktop Chrome with on-device AI support). Add a free Gemini API key below to use AI features."}
                </div>

                {chromeAiStatus === "downloadable" && !isDownloadingModel && (
                    <div className="mt-3">
                        <Button type="button" size="sm" variant="secondary" onClick={handleDownloadChromeAi}>
                            <Download className="mr-2 h-4 w-4" />
                            Download Chrome AI Model
                        </Button>
                    </div>
                )}

                {isDownloadingModel && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Downloading Chrome's built-in AI model{downloadPercent !== null ? ` (${downloadPercent}%)` : ""}...</span>
                    </div>
                )}

                <div className="mt-3">
                    <SettingsToggle
                        label="Use Chrome's built-in AI automatically when ready"
                        description="Automatically use Chrome's on-device model when no Gemini API key or AI plan is set"
                        settingKey="useChromeBuiltInAi"
                        checked={settings.useChromeBuiltInAi}
                        defaultValue={defaultSettings.useChromeBuiltInAi}
                        updateSetting={updateSetting}
                    />
                </div>
            </div>

            <div className="relative mt-4 mb-4 items-center justify-between rounded-lg border p-3 shadow-sm">
                <label htmlFor="geminiApiKey" className="mb-2 block text-sm font-medium">
                    Your Gemini API Key (Bring Your Own Key)
                </label>
                <div className="mb-2 text-sm text-muted-foreground">
                    Get a free API key from{" "}
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                        Google AI Studio
                    </a>
                    . With your own key, cloud Gemini models are used across any Chromium browser without an account or subscription.
                </div>
                <input
                    id="geminiApiKey"
                    name="geminiApiKey"
                    type="password"
                    className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    value={settings.geminiApiKey || ""}
                    onChange={(e) => handleApiKeyChange(e.target.value)}
                    placeholder="AIza..."
                />
                {hasOwnApiKey && <div className="mt-2 text-xs text-green-600">API key saved. Cloud Gemini AI features are now available.</div>}
            </div>

            <SettingsToggle
                label="Auto Cleaner"
                description="Suggest tabs to be closed using AI"
                settingKey="aiAutoCleaner"
                checked={settings.aiAutoCleaner}
                defaultValue={defaultSettings.aiAutoCleaner}
                updateSetting={updateSetting}
                premiumFeature={!hasAnyAiProvider}
            />
            <SettingsToggle
                label="Auto Name Groups"
                description="Automatically name your tab groups using AI"
                settingKey="aiAutoGroupNaming"
                checked={settings.aiAutoGroupNaming}
                defaultValue={defaultSettings.aiAutoGroupNaming}
                updateSetting={updateSetting}
                premiumFeature={!hasAnyAiProvider}
            />
            <SettingsToggle
                label="Prompt to organize"
                description="Organize matching tabs with a short, one-off AI prompt"
                settingKey="aiPromptToOrganize"
                checked={settings.aiPromptToOrganize}
                defaultValue={defaultSettings.aiPromptToOrganize}
                updateSetting={updateSetting}
                premiumFeature={!hasAnyAiProvider}
            />
            <SettingsToggle
                label="Auto Group"
                description="Automatically organize your tabs using AI"
                settingKey="aiAutoOrganizeTabs"
                checked={settings.aiAutoOrganizeTabs}
                defaultValue={defaultSettings.aiAutoOrganizeTabs}
                updateSetting={updateSetting}
                premiumFeature={!hasAnyAiProvider}
            />
            <div className="relative mt-6 items-center justify-between rounded-lg border p-3 shadow-sm">
                <label htmlFor="autoOrganizePrompt" className="mb-2 block text-sm font-medium">
                    Adjust Auto Organizing Prompt
                </label>
                <div className="mb-2 text-sm text-muted-foreground">
                    You can customize the prompt for AI auto-organizing (max 200 characters) -{" "}
                    <a href="https://gist.github.com/maddada/865364f5be840a20311f88ba43d84fd2" target="_blank" rel="noopener noreferrer">
                        Full prompt structure
                    </a>
                </div>
                <textarea
                    id="autoOrganizePrompt"
                    name="autoOrganizePrompt"
                    className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                    maxLength={200}
                    rows={3}
                    defaultValue={settings.autoOrganizePrompt ?? ""}
                    onChange={(e) => debouncedUpdateAutoOrganizePrompt(e.target.value)}
                    disabled={!settings.aiAutoOrganizeTabs || !hasAnyAiProvider}
                    placeholder="Enter your custom prompt here"
                />
                <div className="mt-2 flex justify-end">
                    <div className="mt-1 text-right text-xs text-muted-foreground">{settings.autoOrganizePrompt?.length ?? 0}/200</div>
                </div>
            </div>
        </section>
    );
};
