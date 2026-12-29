import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AutoOrganizeDialog } from "@/components/dialogs/AutoOrganizeDialog";
import { DeleteUselessTabsDialog } from "@/components/dialogs/DeleteUselessTabsDialog";
import { SessionManagementDialog } from "@/components/sessions/SessionManagementDialog";
import { AiFeaturesSection } from "@/pages/settings/sections/AiFeaturesSection";
import { defaultSettings } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { filterSuspendableTabs } from "@/utils/tabs/filterSuspendableTabs";
import { moveGroupToNewWindow } from "@/utils/tabs/moveGroupToNewWindow";
import { Tab } from "@/types/Tab";
import { TabGroup } from "@/types/TabGroup";

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("modal stability and scoped close buttons", () => {
    it("renders AutoOrganizeDialog and DeleteUselessTabsDialog without entrance animations, transforms, or global lucide-x style tags", () => {
        useTabManagerStore.setState({
            autoOrganizeGroups: [{ name: "Docs", color: "blue", tabIds: [1] }],
            deleteUselessTabsGroups: [{ reason: "Duplicates", tabIds: [1] }],
        });
        const tabsById: Record<number, Tab> = {
            1: { id: 1, title: "Docs", url: "https://example.com", index: 0, pinned: false, groupId: -1 } as Tab,
        };

        const { unmount } = render(
            <TooltipProvider>
                <AutoOrganizeDialog open onClose={vi.fn()} tabsById={tabsById} loading={false} />
            </TooltipProvider>
        );
        const autoDialog = screen.getByRole("alertdialog");
        const autoLayers = document.querySelectorAll('[data-state="open"].fixed');
        expect(autoLayers).toHaveLength(2);
        for (const layer of autoLayers) {
            expect(layer.className).not.toMatch(/animate-|fade-|zoom-|slide-/);
        }
        expect(autoDialog.className).not.toMatch(/translate-[xy]-/);
        expect(autoDialog).toHaveClass("inset-0", "m-auto");
        expect(Array.from(document.querySelectorAll("style")).some((s) => s.textContent?.includes("lucide-x"))).toBe(false);
        unmount();

        const { unmount: unmountDelete } = render(
            <TooltipProvider>
                <DeleteUselessTabsDialog open onClose={vi.fn()} tabsById={tabsById} loading={false} />
            </TooltipProvider>
        );
        const deleteDialog = screen.getByRole("alertdialog");
        expect(deleteDialog.className).not.toMatch(/animate-|fade-|zoom-|slide-|translate-[xy]-/);
        expect(deleteDialog).toHaveClass("inset-0", "m-auto");
        expect(Array.from(document.querySelectorAll("style")).some((s) => s.textContent?.includes("lucide-x"))).toBe(false);
        unmountDelete();
    });

    it("hides Dialog close button via prop without injecting a global style tag", () => {
        render(
            <SessionManagementDialog
                isRestoreDialogOpen={true}
                setIsRestoreDialogOpen={vi.fn()}
                savedSessions={[]}
                setSavedSessions={vi.fn()}
            />
        );
        const dialog = screen.getByRole("dialog");
        expect(dialog.className).not.toMatch(/animate-|fade-|zoom-|slide-|translate-[xy]-/);
        expect(Array.from(document.querySelectorAll("style")).some((s) => s.textContent?.includes("lucide-x"))).toBe(false);
        expect(screen.queryByRole("button", { name: "Close" })).toBeInTheDocument(); // footer Close button, no X icon button
        expect(document.querySelector("svg.lucide-x")).toBeNull();
    });
});

describe("Suspend All filtering", () => {
    it("skips active, discarded, audible, pinned (unless allowed), grouped (unless allowed), excluded domains, and internal tabs", () => {
        const tabs = [
            { id: 1, url: "https://keep-active.com", active: true, discarded: false, audible: false, pinned: false, groupId: -1 },
            { id: 2, url: "https://already-discarded.com", active: false, discarded: true, audible: false, pinned: false, groupId: -1 },
            { id: 3, url: "https://music.example.com", active: false, discarded: false, audible: true, pinned: false, groupId: -1 },
            { id: 4, url: "https://pinned.example.com", active: false, discarded: false, audible: false, pinned: true, groupId: -1 },
            { id: 5, url: "https://grouped.example.com", active: false, discarded: false, audible: false, pinned: false, groupId: 7 },
            { id: 6, url: "https://docs.google.com/doc", active: false, discarded: false, audible: false, pinned: false, groupId: -1 },
            { id: 7, url: "chrome://extensions", active: false, discarded: false, audible: false, pinned: false, groupId: -1 },
            { id: 8, url: "https://normal.example.com", active: false, discarded: false, audible: false, pinned: false, groupId: -1 },
        ];

        const filtered = filterSuspendableTabs(tabs, {
            autoSuspendPinnedTabs: false,
            enableSuspendingGroupedTabs: false,
            autoSuspendExcludedDomains: ["*.google.com"],
        });

        expect(filtered.map((t) => t.id)).toEqual([8]);

        const withPinnedAndGrouped = filterSuspendableTabs(tabs, {
            autoSuspendPinnedTabs: true,
            enableSuspendingGroupedTabs: true,
            autoSuspendExcludedDomains: ["*.google.com"],
        });

        expect(withPinnedAndGrouped.map((t) => t.id)).toEqual([4, 5, 8]);
    });
});

describe("moveGroupToNewWindow", () => {
    it("moves a single-tab group to a new window and removes the initial blank tab", async () => {
        const moveGroup = vi.fn().mockResolvedValue(undefined);
        const removeTab = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("chrome", {
            windows: {
                create: vi.fn().mockResolvedValue({ id: 99, tabs: [{ id: 500, groupId: -1 }] }),
            },
            tabGroups: {
                move: moveGroup,
            },
            tabs: {
                query: vi.fn().mockResolvedValue([
                    { id: 500, groupId: -1 },
                    { id: 42, groupId: 10 },
                ]),
                remove: removeTab,
            },
        });

        const singleTabGroup = {
            id: 10,
            title: "Solo",
            color: "blue",
            index: 0,
            tabs: [{ id: 42, title: "Only Tab", url: "https://example.com", index: 0, groupId: 10 }],
        } as TabGroup;

        const newWindowId = await moveGroupToNewWindow(singleTabGroup);
        expect(newWindowId).toBe(99);
        expect(moveGroup).toHaveBeenCalledWith(10, { windowId: 99, index: 0 });
        expect(removeTab).toHaveBeenCalledWith(500);
    });
});

describe("AiFeaturesSection key setup", () => {
    it("re-enables AI toggles automatically when pasting a Gemini API key after all switches were off", () => {
        const updateSetting = vi.fn();
        const updateSettings = vi.fn();

        render(
            <TooltipProvider>
                <AiFeaturesSection
                    settings={{
                        ...defaultSettings,
                        geminiApiKey: "",
                        aiAutoCleaner: false,
                        aiAutoGroupNaming: false,
                        aiPromptToOrganize: false,
                        aiAutoOrganizeTabs: false,
                    }}
                    updateSetting={updateSetting}
                    updateSettings={updateSettings}
                    isPremium={false}
                    debouncedUpdateAutoOrganizePrompt={vi.fn()}
                />
            </TooltipProvider>
        );

        const keyInput = screen.getByPlaceholderText("AIza...");
        fireEvent.change(keyInput, { target: { value: "AIzaTestKey123" } });

        expect(updateSettings).toHaveBeenCalledWith({
            geminiApiKey: "AIzaTestKey123",
            aiAutoCleaner: true,
            aiAutoGroupNaming: true,
            aiPromptToOrganize: true,
            aiAutoOrganizeTabs: true,
        });
    });
});
