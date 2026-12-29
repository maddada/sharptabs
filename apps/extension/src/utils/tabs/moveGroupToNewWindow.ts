import { TabGroup } from "@/types/TabGroup";

export const moveGroupToNewWindow = async (group: TabGroup): Promise<number | undefined> => {
    if (!group.tabs || group.tabs.length === 0) return undefined;

    const newWindow = await chrome.windows.create({});
    const newWindowId = newWindow.id;
    if (!newWindowId) return undefined;

    const initialTabIds = new Set((newWindow.tabs || []).map((t) => t.id).filter((id): id is number => id != null));

    let moved = false;
    try {
        await chrome.tabGroups.move(group.id, { windowId: newWindowId, index: 0 });
        moved = true;
    } catch {
        // Fallback for browsers that disallow chrome.tabGroups.move on single-tab groups
        const orderedTabs = [...group.tabs].sort((a, b) => a.index - b.index);
        const tabIds = orderedTabs.map((t) => t.id);
        await chrome.tabs.ungroup(tabIds);
        for (let i = 0; i < tabIds.length; i++) {
            await chrome.tabs.move(tabIds[i], { windowId: newWindowId, index: i });
        }
        const newGroupId = await chrome.tabs.group({
            tabIds,
            createProperties: { windowId: newWindowId },
        });
        await chrome.tabGroups.update(newGroupId, {
            title: group.title,
            color: group.color,
        });
        moved = true;
    }

    if (moved) {
        // Close the empty new tab created alongside the new window
        const tabs = await chrome.tabs.query({ windowId: newWindowId });
        for (const tab of tabs) {
            if (tab.id != null && initialTabIds.has(tab.id) && tab.groupId === -1) {
                try {
                    await chrome.tabs.remove(tab.id);
                } catch {
                    // Already closed
                }
            }
        }
    }

    return newWindowId;
};
