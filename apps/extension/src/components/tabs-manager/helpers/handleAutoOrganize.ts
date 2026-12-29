import { useSettingsStore } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { useTabsStore } from "@/stores/tabsStore";
import { ColorEnum } from "@/types/TabGroup";
import { organizeTabsWithChromeAi, promptOrganizeTabsWithChromeAi } from "@/utils/ai/chromeBuiltInAi";
import { getUnavailableAiMessage, resolveAiProvider } from "@/utils/ai/resolveAiProvider";
import { extractActualTabUrl } from "@/utils/ai/tabBatching";
import { callGeminiDirect } from "@/utils/geminiDirectCall";
import { getAutoOrganizePrompt, getPromptToOrganizePrompt } from "@/utils/tabs/getGroupingPrompts";
import { getPromptOrganizationFallback } from "@/utils/tabs/getPromptOrganizationFallback";
import type { PromptType } from "@packages/shared/gemini-config";
import { toast } from "sonner";
import { loadTabs } from "./loadTabs";
import { chromeTabsGroup } from "@/utils/tabs/chromeTabsGroup";
import { getConvexProxyUrl } from "@/utils/getConvexProxyUrl";

interface SuggestedGroup {
    name: string;
    color: ColorEnum;
    tabIds: number[];
}

export async function handleAutoOrganize(isPremium: boolean, userEmail?: string | null, geminiApiKey?: string, organizationInstruction?: string) {
    const { regularTabs, tabGroups } = useTabsStore.getState();
    const { setToastDuration, setIsAutoOrganizeDialogOpen, setAutoOrganizeGroups, setIsAutoOrganizeLoading } = useTabManagerStore.getState().actions;
    const { useChromeBuiltInAi, autoOrganizePrompt } = useSettingsStore.getState().settings;
    const normalizedInstruction = organizationInstruction?.trim();
    const isPromptOrganize = Boolean(normalizedInstruction);

    setIsAutoOrganizeLoading(true);

    try {
        const provider = await resolveAiProvider({
            isPremium,
            userEmail,
            geminiApiKey,
            useChromeBuiltInAi,
        });

        if (provider.kind === "none") {
            setIsAutoOrganizeLoading(false);
            toast.error(getUnavailableAiMessage(isPromptOrganize ? "Prompt to organize" : "AI Auto Group", provider));
            return;
        }

        // Auto Group works on ungrouped tabs. A user prompt may also move tabs
        // out of existing groups, so make all non-pinned tabs available to it.
        const sourceTabs = isPromptOrganize ? [...regularTabs, ...tabGroups.flatMap((group) => group.tabs)] : regularTabs;
        const fullTabsToAnalyze = sourceTabs.map((tab) => ({
            id: tab.id,
            title: tab.title,
            url: extractActualTabUrl(tab.url) || "No URL",
        }));

        const tabsToAnalyze = fullTabsToAnalyze.map((tab) => ({
            id: tab.id,
            title: tab.title.slice(0, 40),
            url: tab.url.length > 50 ? tab.url.slice(0, 50) : tab.url,
        }));

        if (tabsToAnalyze.length === 0) {
            toast.error(isPromptOrganize ? "No tabs to organize." : "No ungrouped tabs to organize.");
            setIsAutoOrganizeLoading(false);
            return;
        }

        const promptType: PromptType = isPromptOrganize ? "promptOrganize" : "organize";
        const fallbackGroup =
            isPromptOrganize && normalizedInstruction ? getPromptOrganizationFallback(fullTabsToAnalyze, normalizedInstruction) : null;

        const loadingToastId =
            provider.kind === "chrome"
                ? toast.loading(
                      isPromptOrganize
                          ? `Finding matching tabs with Chrome AI (${tabsToAnalyze.length})...`
                          : `Organizing ${tabsToAnalyze.length} tabs with Chrome AI...`,
                      { position: "top-center", closeButton: true }
                  )
                : undefined;

        const onChromeProgress = (completed: number, total: number) => {
            if (loadingToastId === undefined || total <= 1) return;
            const label = isPromptOrganize
                ? `Finding matching tabs with Chrome AI (batch ${completed}/${total})...`
                : `Organizing ${tabsToAnalyze.length} tabs with Chrome AI (batch ${completed}/${total})...`;
            toast.loading(label, { id: loadingToastId, position: "top-center", closeButton: true });
        };

        // Create the AI promise - supports Chrome's built-in AI (programmatic batching), BYOK, and Premium proxy
        const aiPromise = async () => {
            if (provider.kind === "chrome") {
                let groups = isPromptOrganize
                    ? await promptOrganizeTabsWithChromeAi(fullTabsToAnalyze, normalizedInstruction ?? "", { onProgress: onChromeProgress })
                    : await organizeTabsWithChromeAi(fullTabsToAnalyze, {
                          customPrompt: autoOrganizePrompt,
                          onProgress: onChromeProgress,
                      });

                if (groups.length === 0 && fallbackGroup) {
                    console.log("Chrome AI returned no usable matching tabs, using local prompt matching:", fallbackGroup);
                    groups = [fallbackGroup];
                }

                return {
                    groups,
                    analyzedTabCount: fullTabsToAnalyze.length,
                    matchedTabCount: groups.reduce((total, group) => total + group.tabIds.length, 0),
                };
            }

            // Build cloud prompt
            const prompt = isPromptOrganize
                ? getPromptToOrganizePrompt(tabsToAnalyze, normalizedInstruction ?? "")
                : getAutoOrganizePrompt(tabsToAnalyze);
            console.log("prompt to organize:", prompt);

            let responseText: string;

            if (provider.kind === "byok") {
                // BYOK: Call Gemini API directly from frontend
                responseText = await callGeminiDirect(provider.apiKey, prompt, promptType);
            } else {
                // Premium: Use backend proxy
                const convexUrl = getConvexProxyUrl();

                if (!convexUrl) {
                    throw new Error("Convex URL not configured");
                }

                const response = await fetch(`${convexUrl}/gemini-proxy`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        email: provider.email,
                        prompt: prompt,
                        promptType,
                        ...(isPromptOrganize ? { userInstruction: normalizedInstruction } : {}),
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.log(`API error for auto organize: ${response.status} ${response.statusText} - ${errorText}`);
                    throw new Error(`${errorText}`);
                }

                const result = await response.json();
                responseText = result.candidates?.[0]?.content?.parts?.[0]?.text || "";

                if (!responseText) {
                    throw new Error("AI did not return a valid response");
                }
            }

            console.log("response to auto organize:", responseText);

            // Parse JSON from response
            const jsonStart = responseText.indexOf("[");
            const jsonEnd = responseText.lastIndexOf("]");
            let groups: SuggestedGroup[] = [];
            if (jsonStart !== -1 && jsonEnd !== -1) {
                try {
                    const parsedGroups: unknown = JSON.parse(responseText.slice(jsonStart, jsonEnd + 1));
                    groups = validateSuggestedGroups(parsedGroups, new Set(tabsToAnalyze.map((tab) => tab.id)));
                } catch (error) {
                    if (!fallbackGroup) throw error;
                }
            } else if (!fallbackGroup) {
                throw new Error("AI did not return a valid JSON array.");
            }

            if (groups.length === 0 && fallbackGroup) {
                console.log("AI returned no usable matching tabs, using local prompt matching:", fallbackGroup);
                groups = [fallbackGroup];
            }

            return {
                groups,
                analyzedTabCount: tabsToAnalyze.length,
                matchedTabCount: groups.reduce((total, group) => total + group.tabIds.length, 0),
            };
        };

        // Execute the promise and show toast feedback
        const promise = aiPromise();

        if (loadingToastId !== undefined) {
            try {
                const data = await promise;
                const successMessage = isPromptOrganize
                    ? data.groups.length === 0
                        ? "No tabs matched your prompt"
                        : `Found ${data.matchedTabCount} tabs for ${data.groups.length} ${data.groups.length === 1 ? "group" : "groups"}`
                    : `Successfully organized ${data.analyzedTabCount} tabs into ${data.groups.length} groups`;
                toast.success(successMessage, { id: loadingToastId, position: "top-center", duration: 3000 });
                setAutoOrganizeGroups(data.groups);
                if (data.groups.length > 0) setIsAutoOrganizeDialogOpen(true);
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : "Failed to organize tabs. Please try again.";
                toast.error(errorMessage, { id: loadingToastId, position: "top-center", duration: 4000 });
                throw error;
            }
        } else {
            // Use toast.promise for automatic loading/success/error handling
            toast.promise(promise, {
                position: "top-center",
                loading: isPromptOrganize
                    ? `Finding tabs that match your prompt (${tabsToAnalyze.length})...`
                    : `Analyzing ungrouped tabs (${tabsToAnalyze.length}) and organizing them by topic...`,
                closeButton: true,
                duration: 3000,
                success: (data) => {
                    if (isPromptOrganize) {
                        if (data.groups.length === 0) return "No tabs matched your prompt";
                        return `Found ${data.matchedTabCount} tabs for ${data.groups.length} ${data.groups.length === 1 ? "group" : "groups"}`;
                    }
                    return `Successfully organized ${data.analyzedTabCount} tabs into ${data.groups.length} groups`;
                },
                error: (error) => {
                    // Don't show error if it's because the tab is in the middle of another group
                    if (error.message.includes("in the middle of another group")) {
                        return null;
                    }

                    const errorMessage = error instanceof Error ? error.message : "Failed to organize tabs. Please try again.";
                    return errorMessage;
                },
            });

            // Await the actual result
            const { groups } = await promise;

            setAutoOrganizeGroups(groups);
            if (groups.length > 0) setIsAutoOrganizeDialogOpen(true);
        }
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.log("Failed to get AI grouping: ", errorMessage);
    } finally {
        setIsAutoOrganizeLoading(false);
        setToastDuration(4000);
    }
}

function validateSuggestedGroups(value: unknown, availableTabIds: Set<number>): SuggestedGroup[] {
    if (!Array.isArray(value)) throw new Error("AI did not return a valid list of groups.");

    const seenTabIds = new Set<number>();

    return value
        .map((group): SuggestedGroup | null => {
            if (!group || typeof group !== "object") return null;

            const candidate = group as { name?: unknown; color?: unknown; tabIds?: unknown };
            if (typeof candidate.name !== "string" || !Array.isArray(candidate.tabIds)) return null;

            const tabIds = candidate.tabIds.filter((tabId): tabId is number => {
                if (typeof tabId !== "number" || !availableTabIds.has(tabId) || seenTabIds.has(tabId)) return false;
                seenTabIds.add(tabId);
                return true;
            });

            if (tabIds.length === 0) return null;

            return {
                name: candidate.name.trim().slice(0, 14) || "Organized",
                color: verifyAllowedColor(typeof candidate.color === "string" ? candidate.color : "blue"),
                tabIds,
            };
        })
        .filter((group): group is SuggestedGroup => group !== null);
}

const sleep = async (ms: number) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
};

// Handler to apply the AI grouping
export async function handleAcceptAutoOrganize(selectedColor?: ColorEnum) {
    const { setIsAutoOrganizeDialogOpen, setAutoOrganizeGroups } = useTabManagerStore.getState().actions;
    const autoOrganizeGroups = useTabManagerStore.getState().autoOrganizeGroups;

    setIsAutoOrganizeDialogOpen(false);

    if (!autoOrganizeGroups || autoOrganizeGroups.length === 0) return;

    const tabs = await chrome.tabs.query({ windowId: chrome.windows.WINDOW_ID_CURRENT });

    // Get all current tab IDs for validation
    const currentTabIds = new Set(tabs.map((tab) => tab.id).filter((id) => id !== undefined));

    // Create the promise for applying organization
    const applyOrganizationPromise = async () => {
        let successfulGroupCount = 0;
        const newGroupIds = new Set<number>();

        let otherGroupExists = false;
        let otherGroupTabGroupId: number | null = null;
        let otherGroupTabIds: number[] = [];

        (window as any).isAutoOrganizing = true;
        try {
            for (let i = 0; i < autoOrganizeGroups.length; i++) {
                const group = autoOrganizeGroups[i];

                // Filter out tab IDs that don't exist in the current window
                const validTabIds = group.tabIds.filter((tabId) => currentTabIds.has(tabId));

                if (validTabIds.length === 0) {
                    console.log(`Skipping group "${group.name}" - no valid tab IDs found`);
                    continue;
                }

                // Log if some tab IDs were filtered out
                if (validTabIds.length !== group.tabIds.length) {
                    const invalidTabIds = group.tabIds.filter((tabId) => !currentTabIds.has(tabId));
                    console.log(`Some tab IDs in group "${group.name}" don't exist and were filtered out:`, invalidTabIds);
                }

                try {
                    const tabGroupId = await chromeTabsGroup(validTabIds, { windowId: chrome.windows.WINDOW_ID_CURRENT });

                    // Set group color and title immediately so a group is never left unnamed if moving fails
                    const colorToUse = selectedColor || (verifyAllowedColor(group.color || "blue") as chrome.tabGroups.ColorEnum);
                    await chrome.tabGroups.update(tabGroupId, { title: group.name, color: colorToUse });

                    try {
                        if (group.name !== "Other") {
                            await chrome.tabGroups.move(tabGroupId, { index: -1 });
                        } else {
                            otherGroupExists = true;
                            otherGroupTabGroupId = tabGroupId;
                            otherGroupTabIds = validTabIds;
                        }
                    } catch (err) {
                        console.log(`Failed to move tab group ${group.name} to end of window while auto organizing: ${err}`);
                    }

                    // Save the newly created group ID
                    newGroupIds.add(tabGroupId);
                    successfulGroupCount++;

                    await sleep(100);
                } catch (err) {
                    console.log(`Failed to create group "${group.name}":`, err);
                }
            }

            if (otherGroupExists && otherGroupTabGroupId !== null && otherGroupTabIds.length > 0) {
                try {
                    await chrome.tabGroups.move(otherGroupTabGroupId, { index: -1 });
                } catch (err) {
                    console.log(`Failed to move "Other" group to end of window: ${err}`);
                }
            }

            // After all groups are created, collapse them
            const setCollapsedGroups = useTabsStore.getState().actions.setCollapsedGroups;
            const collapsedGroups = useTabsStore.getState().collapsedGroups;
            setCollapsedGroups(new Set([...collapsedGroups, ...newGroupIds]));
        } finally {
            (window as any).isAutoOrganizing = false;
        }

        return { groupCount: successfulGroupCount };
    };

    try {
        // Execute the promise and show toast feedback
        const promise = applyOrganizationPromise();

        // Use toast.promise for automatic loading/success/error handling
        toast.promise(promise, {
            loading: "Applying auto organization...",
            position: "top-center",
            success: (data) => {
                toast.dismiss();
                return `Successfully created ${data.groupCount} tab groups`;
            },
            error: (error) => {
                const errorMessage = error instanceof Error ? error.message : "Failed to apply auto organization. Please try again.";
                return errorMessage;
            },
        });

        // Await the actual result
        await promise;
    } catch (err) {
        console.log("Failed to apply auto organization. Please try again.", err);
    }

    setAutoOrganizeGroups([]);
    // Reload tabs/groups
    loadTabs("auto-organize");
}

function verifyAllowedColor(color: string): ColorEnum {
    const allowedColors = ["blue", "cyan", "green", "orange", "pink", "purple", "red", "yellow", "grey"];

    if (allowedColors.includes(color)) {
        return color as ColorEnum;
    }

    return "blue" as ColorEnum;
}
