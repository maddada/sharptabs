import { isExcludedDomain } from "./isExcludedDomain";
import { isNewTab } from "./isNewTab";

export interface SuspendFilterOptions {
    autoSuspendPinnedTabs?: boolean;
    enableSuspendingGroupedTabs?: boolean;
    autoSuspendExcludedDomains?: string[];
}

export function isNonDiscardableUrl(url: string | undefined): boolean {
    if (!url) return true;
    return (
        url.startsWith("chrome://") ||
        url.startsWith("chrome-extension://") ||
        url.startsWith("edge://") ||
        url.startsWith("about:")
    );
}

export function filterSuspendableTabs<T extends Pick<chrome.tabs.Tab, "id" | "url" | "active" | "discarded" | "audible" | "pinned" | "groupId">>(
    tabs: T[],
    options: SuspendFilterOptions
): T[] {
    const allowPinned = Boolean(options.autoSuspendPinnedTabs);
    const allowGrouped = options.enableSuspendingGroupedTabs ?? true;
    const excludedDomains = options.autoSuspendExcludedDomains || [];

    return tabs.filter((tab) => {
        if (tab.id == null) return false;
        if (tab.active) return false;
        if (tab.discarded) return false;
        if (tab.audible) return false;
        if (tab.pinned && !allowPinned) return false;
        if (tab.groupId != null && tab.groupId !== -1 && !allowGrouped) return false;
        if (isNonDiscardableUrl(tab.url) || isNewTab({ url: tab.url } as chrome.tabs.Tab)) return false;
        if (isExcludedDomain(tab.url, excludedDomains)) return false;
        return true;
    });
}
