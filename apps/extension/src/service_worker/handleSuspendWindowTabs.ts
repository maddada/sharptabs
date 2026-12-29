import { discardTabsNativelySafely } from "@/utils/tabs/discardTabsNativelySafely";
import { filterSuspendableTabs } from "@/utils/tabs/filterSuspendableTabs";

export async function handleSuspendWindowTabs() {
    console.log(`[Suspend] handleSuspendWindowTabs called`);

    const [tabs, settings] = await Promise.all([
        chrome.tabs.query({ currentWindow: true }),
        chrome.storage.local.get(["autoSuspendPinnedTabs", "enableSuspendingGroupedTabs", "autoSuspendExcludedDomains"]),
    ]);

    const tabsToSuspend = filterSuspendableTabs(tabs, {
        autoSuspendPinnedTabs: settings.autoSuspendPinnedTabs,
        enableSuspendingGroupedTabs: settings.enableSuspendingGroupedTabs,
        autoSuspendExcludedDomains: settings.autoSuspendExcludedDomains,
    });

    console.log(`[Suspend] Found ${tabsToSuspend.length} tab(s) to suspend in window`);

    if (tabsToSuspend.length === 0) return;

    const tabIdsToDiscard = tabsToSuspend.map((t) => t.id).filter((id): id is number => typeof id === "number");
    const windowId = tabs[0]?.windowId;
    await discardTabsNativelySafely(tabIdsToDiscard, { windowId });
}
