import { useSettingsStore } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { useTabsStore } from "@/stores/tabsStore";
import { deleteUselessTabsWithChromeAi } from "@/utils/ai/chromeBuiltInAi";
import { getUnavailableAiMessage, resolveAiProvider } from "@/utils/ai/resolveAiProvider";
import { consolidateUselessTabGroups, extractActualTabUrl } from "@/utils/ai/tabBatching";
import { callGeminiDirect } from "@/utils/geminiDirectCall";
import { getConvexProxyUrl } from "@/utils/getConvexProxyUrl";
import { getDeleteUselessTabsPrompt } from "@/utils/tabs/getGroupingPrompts";
import { toast } from "sonner";
import { loadTabs } from "./loadTabs";

export async function handleDeleteUselessTabs(isPremium: boolean, userEmail?: string | null, geminiApiKey?: string) {
    const { pinnedTabs, regularTabs, tabGroups } = useTabsStore.getState();
    const groupedTabs = tabGroups.map((group) => group.tabs).flat();
    const allTabs = [...pinnedTabs, ...regularTabs, ...groupedTabs];
    const { useChromeBuiltInAi } = useSettingsStore.getState().settings;
    const {
        setToastDuration,
        setIsDeleteUselessTabsDialogOpen,
        setCloseUselessTabsGroups: setDeleteUselessTabsGroups,
        setIsDeleteUselessTabsLoading,
    } = useTabManagerStore.getState().actions;

    setIsDeleteUselessTabsLoading(true);

    try {
        const provider = await resolveAiProvider({
            isPremium,
            userEmail,
            geminiApiKey,
            useChromeBuiltInAi,
        });

        if (provider.kind === "none") {
            setIsDeleteUselessTabsLoading(false);
            toast.error(getUnavailableAiMessage("AI Auto Clean", provider));
            return;
        }

        // Gather all tabs to analyze
        const fullTabsToAnalyze = allTabs.map((tab) => ({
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
            toast.error("No tabs to analyze.");
            setIsDeleteUselessTabsLoading(false);
            return;
        }

        const loadingToastId =
            provider.kind === "chrome"
                ? toast.loading(`Analyzing ${tabsToAnalyze.length} tabs with Chrome AI...`, {
                      position: "top-center",
                      closeButton: true,
                  })
                : undefined;

        const onChromeProgress = (completed: number, total: number) => {
            if (loadingToastId === undefined || total <= 1) return;
            toast.loading(`Analyzing ${tabsToAnalyze.length} tabs with Chrome AI (batch ${completed}/${total})...`, {
                id: loadingToastId,
                position: "top-center",
                closeButton: true,
            });
        };

        // Create the AI promise - supports Chrome's built-in AI (programmatic batching), BYOK, and Premium proxy
        const aiPromise = async () => {
            if (provider.kind === "chrome") {
                const groups = await deleteUselessTabsWithChromeAi(fullTabsToAnalyze, { onProgress: onChromeProgress });
                return { groups, tabCount: fullTabsToAnalyze.length };
            }

            const prompt = getDeleteUselessTabsPrompt(tabsToAnalyze);
            console.log("prompt to delete useless tabs:", prompt);

            let responseText: string;

            if (provider.kind === "byok") {
                // BYOK: Call Gemini API directly from frontend
                responseText = await callGeminiDirect(provider.apiKey, prompt, "deleteUseless");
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
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.log(`API error for delete useless tabs: ${response.status} ${response.statusText} - ${errorText}`);
                    throw new Error(`${errorText}`);
                }

                const result = await response.json();
                responseText = result.candidates?.[0]?.content?.parts?.[0]?.text || "";

                if (!responseText) {
                    throw new Error("AI did not return a valid response");
                }
            }

            console.log("response to delete useless tabs:", responseText);

            // Parse JSON from response
            const jsonStart = responseText.indexOf("[");
            const jsonEnd = responseText.lastIndexOf("]");
            if (jsonStart === -1 || jsonEnd === -1) {
                throw new Error("AI did not return a valid JSON array.");
            }
            const parsedGroups = JSON.parse(responseText.slice(jsonStart, jsonEnd + 1));
            const groups = consolidateUselessTabGroups(parsedGroups, new Set(tabsToAnalyze.map((t) => t.id)));

            return { groups, tabCount: tabsToAnalyze.length };
        };

        // Execute the promise and show toast feedback
        const promise = aiPromise();

        if (loadingToastId !== undefined) {
            try {
                const data = await promise;
                const totalUselessTabs = data.groups.reduce((sum, group) => sum + group.tabIds.length, 0);
                const message =
                    totalUselessTabs === 0
                        ? "No useless tabs found"
                        : `Found ${totalUselessTabs} useless tabs across ${data.groups.length} categories`;
                toast.success(message, { id: loadingToastId, position: "top-center", duration: 3000 });
                setDeleteUselessTabsGroups(data.groups);
                setIsDeleteUselessTabsDialogOpen(true);
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : "Failed to analyze tabs. Please try again.";
                toast.error(errorMessage, { id: loadingToastId, position: "top-center", duration: 4000 });
                throw error;
            }
        } else {
            // Use toast.promise for automatic loading/success/error handling
            toast.promise(promise, {
                position: "top-center",
                loading: `Analyzing ${tabsToAnalyze.length} tabs to identify useless ones...`,
                closeButton: true,
                duration: 3000,
                success: (data) => {
                    const totalUselessTabs = data.groups.reduce((sum: number, group: any) => sum + group.tabIds.length, 0);
                    if (totalUselessTabs === 0) {
                        return "No useless tabs found";
                    }
                    return `Found ${totalUselessTabs} useless tabs across ${data.groups.length} categories`;
                },
                error: (error) => {
                    const errorMessage = error instanceof Error ? error.message : "Failed to analyze tabs. Please try again.";
                    return errorMessage;
                },
            });

            // Await the actual result
            const { groups } = await promise;

            setDeleteUselessTabsGroups(groups);
            setIsDeleteUselessTabsDialogOpen(true);
        }
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.log("Failed to get AI analysis: ", errorMessage);
    } finally {
        setIsDeleteUselessTabsLoading(false);
        setToastDuration(4000);
    }
}

// Handler to apply the tab deletion
export async function handleAcceptDeleteUselessTabs() {
    const { setIsDeleteUselessTabsDialogOpen, setCloseUselessTabsGroups: setDeleteUselessTabsGroups } = useTabManagerStore.getState().actions;
    const deleteUselessTabsGroups = useTabManagerStore.getState().deleteUselessTabsGroups;

    setIsDeleteUselessTabsDialogOpen(false);

    if (!deleteUselessTabsGroups || deleteUselessTabsGroups.length === 0) return;

    const tabs = await chrome.tabs.query({ windowId: chrome.windows.WINDOW_ID_CURRENT });

    // Get all current tab IDs for validation
    const currentTabIds = new Set(tabs.map((tab) => tab.id).filter((id) => id !== undefined));

    // Create the promise for applying deletion
    const applyDeletionPromise = async () => {
        let deletedCount = 0;

        for (let i = 0; i < deleteUselessTabsGroups.length; i++) {
            const group = deleteUselessTabsGroups[i];

            // Filter out tab IDs that don't exist in the current window
            const validTabIds = group.tabIds.filter((tabId) => currentTabIds.has(tabId));

            if (validTabIds.length === 0) {
                console.log(`Skipping group "${group.reason}" - no valid tab IDs found`);
                continue;
            }

            // Log if some tab IDs were filtered out
            if (validTabIds.length !== group.tabIds.length) {
                const invalidTabIds = group.tabIds.filter((tabId) => !currentTabIds.has(tabId));
                console.log(`Some tab IDs in group "${group.reason}" don't exist and were filtered out:`, invalidTabIds);
            }

            try {
                console.log(`Deleting ${validTabIds.length} tabs for reason: ${group.reason}`);

                // Close the tabs
                await chrome.tabs.remove(validTabIds);
                deletedCount += validTabIds.length;
            } catch (err) {
                console.log(`Failed to delete tabs for reason "${group.reason}":`, err);
            }
        }

        return { deletedCount };
    };

    try {
        // Execute the promise and show toast feedback
        const promise = applyDeletionPromise();

        // Use toast.promise for automatic loading/success/error handling
        toast.promise(promise, {
            loading: "Deleting useless tabs...",
            position: "top-center",
            success: (data) => {
                toast.dismiss();
                return `Successfully deleted ${data.deletedCount} useless tabs`;
            },
            error: (error) => {
                const errorMessage = error instanceof Error ? error.message : "Failed to delete useless tabs. Please try again.";
                return errorMessage;
            },
        });

        // Await the actual result
        await promise;
    } catch (err) {
        console.log("Failed to delete useless tabs. Please try again.", err);
    }

    setDeleteUselessTabsGroups([]);
    // Reload tabs/groups
    loadTabs("delete-useless-tabs");
}
