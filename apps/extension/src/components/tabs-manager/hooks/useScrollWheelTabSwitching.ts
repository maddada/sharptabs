import { useEffect, useRef } from "react";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { useTabsStore } from "@/stores/tabsStore";

// Wheel movement (in pixels) that flips one tab. Trackpads send many small deltas, mouse wheels send ~100 per notch.
const PIXELS_PER_TAB = 50;
// How long a requested tab counts as the current one while Chrome catches up on rapid scrolling.
const PENDING_TAB_MS = 400;
// Drop leftover movement after a pause so the next scroll starts fresh.
const IDLE_RESET_MS = 200;

/**
 * When "Scroll wheel switches tabs" is on, scrolling over the tab list activates the previous (up) or
 * next (down) tab in the list instead of scrolling it. Holding Alt/Option scrolls the list normally;
 * Ctrl/Cmd are left alone so zooming still works. `orderedTabIds` is the current window's tabs in list
 * order, already limited to the active workspace.
 */
export function useScrollWheelTabSwitching(orderedTabIds: number[]) {
    const enabled = useSettingsStore((s) => s.settings.scrollWheelSwitchesTabs);
    const scrollContainerRef = useTabManagerStore((s) => s.scrollContainerRef);
    const orderedTabIdsRef = useRef(orderedTabIds);
    useEffect(() => {
        orderedTabIdsRef.current = orderedTabIds;
    }, [orderedTabIds]);

    useEffect(() => {
        if (!enabled) return;

        let accumulated = 0;
        let idleTimer: ReturnType<typeof setTimeout> | null = null;
        let pending: { tabId: number; at: number } | null = null;

        const isOverTabList = (target: HTMLElement) => {
            if (target.closest("[data-other-windows]")) return false;
            if (target.closest("[data-tab-id]")) return true;
            const container = scrollContainerRef?.current;
            return !!container && container.contains(target);
        };

        const switchBy = (steps: number) => {
            const ids = orderedTabIdsRef.current;
            if (ids.length === 0) return;

            const storeActive = useTabsStore.getState().activeTabId;
            const current = pending && Date.now() - pending.at < PENDING_TAB_MS ? pending.tabId : storeActive;
            const currentIndex = ids.indexOf(current);
            const targetIndex = currentIndex === -1 ? (steps > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, currentIndex + steps));
            const targetId = ids[targetIndex];
            if (targetId == null || targetId === current) return;

            pending = { tabId: targetId, at: Date.now() };
            chrome.tabs.update(targetId, { active: true }).catch((error) => {
                console.error("[Scroll wheel tabs] Could not switch tab:", error);
            });
            const container = scrollContainerRef?.current;
            const element = container?.querySelector(`[data-tab-id="${targetId}"]`);
            element?.scrollIntoView({ block: "nearest" });
        };

        const handleWheel = (e: WheelEvent) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
            const target = e.target as HTMLElement | null;
            if (!target || !isOverTabList(target)) return;

            e.preventDefault();

            const scale = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1;
            accumulated += e.deltaY * scale;

            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                accumulated = 0;
            }, IDLE_RESET_MS);

            // One tab per wheel event at most, so a fast flick doesn't skip past many tabs at once.
            if (Math.abs(accumulated) >= PIXELS_PER_TAB) {
                switchBy(accumulated > 0 ? 1 : -1);
                accumulated = 0;
            }
        };

        // Non-passive so preventDefault can stop the list from scrolling.
        document.addEventListener("wheel", handleWheel, { passive: false, capture: true });
        return () => {
            document.removeEventListener("wheel", handleWheel, { capture: true });
            if (idleTimer) clearTimeout(idleTimer);
        };
    }, [enabled, scrollContainerRef]);
}
