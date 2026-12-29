import { SavedSession } from "@/types/SavedSession";
import { TabGroup } from "@/types/TabGroup";
import { chromeTabsGroup } from "@/utils/tabs/chromeTabsGroup";
import { restoreActiveWorkspace, restoreWorkspaceAssignments } from "@/utils/workspaces/workspaceRestore";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function restoreSessionInBackground(sessionToRestore: SavedSession, slowerRestoration: boolean): Promise<number> {
    const sleepDelay = slowerRestoration ? 150 : 20;

    const newWindow = await chrome.windows.create({});
    const newWindowId = newWindow.id;
    if (!newWindowId) {
        throw new Error("Failed to create a new window.");
    }

    const initialTab = newWindow.tabs?.[0];
    let createdCount = 0;

    // 1. Restore pinned tabs
    for (const tab of sessionToRestore.pinnedTabs || []) {
        try {
            const createdTab = await chrome.tabs.create({
                windowId: newWindowId,
                url: tab.url,
                active: false,
            });
            if (createdTab.id != null) {
                createdCount++;
                await chrome.tabs.update(createdTab.id, { pinned: true });
            }
        } catch (error) {
            console.log(`Error restoring pinned tab: ${tab.url}`, error);
        }
    }

    // 2. Restore tab groups
    for (const group of sessionToRestore.tabGroups || []) {
        try {
            if (!group.tabs || group.tabs.length === 0) continue;
            const tabIdsForGroup: number[] = [];
            for (const tab of group.tabs) {
                try {
                    await sleep(sleepDelay);
                    const createdTab = await chrome.tabs.create({
                        windowId: newWindowId,
                        url: tab.url,
                        active: false,
                    });
                    if (createdTab.id != null) {
                        createdCount++;
                        tabIdsForGroup.push(createdTab.id);
                    }
                } catch (error) {
                    console.log(`Error creating tab for group ${group.title}: ${tab.url}`, error);
                }
            }
            if (tabIdsForGroup.length > 0) {
                try {
                    await sleep(sleepDelay);
                    const newGroupId = await chromeTabsGroup(tabIdsForGroup, { windowId: newWindowId });
                    await sleep(sleepDelay);
                    await chrome.tabGroups.update(newGroupId, {
                        title: group.title,
                        color: group.color,
                    });
                } catch (error) {
                    console.log(`Error creating or updating tab group: ${group.title}`, error);
                }
            }
        } catch (error) {
            console.log(`Error restoring group: ${group.title}`, error);
        }
    }

    // 3. Restore regular tabs
    for (const tab of sessionToRestore.regularTabs || []) {
        try {
            const createdTab = await chrome.tabs.create({
                windowId: newWindowId,
                url: tab.url,
                active: false,
            });
            if (createdTab.id != null) {
                createdCount++;
            }
            await sleep(sleepDelay);
        } catch (error) {
            console.log(`Error restoring regular tab: ${tab.url}`, error);
        }
    }

    // 4. Close the initial blank tab only if at least one tab was created
    if (createdCount > 0 && initialTab?.id != null) {
        try {
            await chrome.tabs.get(initialTab.id);
            await chrome.tabs.remove(initialTab.id);
        } catch (error) {
            console.info("[Session Restore] Initial tab likely already closed or invalid.", error);
        }
    }

    // 5. Restore workspace assignments if saved in the session
    if (sessionToRestore.workspaceAssignments) {
        try {
            await restoreWorkspaceAssignments(newWindowId, sessionToRestore.workspaceAssignments);
            if (sessionToRestore.activeWorkspace) {
                await restoreActiveWorkspace(newWindowId, sessionToRestore.activeWorkspace);
            }
        } catch (error) {
            console.error("[Session Restore] Error restoring workspace data:", error);
        }
    }

    return newWindowId;
}

export async function restoreSingleGroupInBackground(group: TabGroup, targetWindowId: number, slowerRestoration: boolean): Promise<number> {
    if (!group.tabs || group.tabs.length === 0) {
        throw new Error("Cannot restore an empty group.");
    }

    const sleepDelay = slowerRestoration ? 150 : 20;
    const tabIdsForGroup: number[] = [];

    for (const tab of group.tabs) {
        try {
            await sleep(sleepDelay);
            const createdTab = await chrome.tabs.create({
                windowId: targetWindowId,
                url: tab.url,
                active: false,
            });
            if (createdTab.id != null) {
                tabIdsForGroup.push(createdTab.id);
            }
        } catch (error) {
            console.log(`Error creating tab for group ${group.title}: ${tab.url}`, error);
        }
    }

    if (tabIdsForGroup.length === 0) {
        throw new Error(`Failed to restore any tabs for group "${group.title || "Untitled Group"}".`);
    }

    await sleep(sleepDelay);
    const newGroupId = await chromeTabsGroup(tabIdsForGroup, { windowId: targetWindowId });
    await sleep(sleepDelay);
    await chrome.tabGroups.update(newGroupId, {
        title: group.title,
        color: group.color,
    });

    return newGroupId;
}
