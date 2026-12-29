import { describe, expect, it, vi } from "vitest";
import { stripStaleTabIdsAgainstOpenTabs, stripTabIdsFromAssignments } from "@/utils/workspaces/workspaceMigration";
import { filterItemsByWorkspace, findWorkspaceForActiveTab, isTabInWorkspace } from "@/utils/workspaces/workspaceFilter";
import { reconcileWorkspaceAssignmentsForWindow } from "@/utils/workspaces/workspaceSync";
import { WorkspaceAssignments, WorkspaceDefinition } from "@/types/Workspace";
import { Tab } from "@/types/Tab";
import { CombinedItem, ItemType } from "@/types/CombinedItem";

const workspaces: WorkspaceDefinition[] = [
    { id: "general", name: "General", icon: "Home", isDefault: true },
    { id: "work", name: "Work", icon: "Briefcase", isDefault: false },
    { id: "home", name: "Home", icon: "Heart", isDefault: false },
];

describe("stale tab IDs after a browser restart", () => {
    const makeAssignments = (): WorkspaceAssignments => ({
        work: { groups: [], tabs: [{ url: "https://work.example/", title: "Work", index: 0, tabId: 5 }] },
        home: { groups: [], tabs: [{ url: "https://home.example/", title: "Home", index: 1, tabId: 9 }] },
    });
    // After restart Chrome reused ID 5 for the Home tab.
    const homeTab = { id: 5, url: "https://home.example/" } as Tab;

    it("a reused tab ID puts the Home tab in Work before cleanup", () => {
        expect(isTabInWorkspace(homeTab, "work", makeAssignments())).toBe(true);
    });

    it("after cleanup tabs match by URL again, so Home stays out of Work", () => {
        const assignments = makeAssignments();
        expect(stripTabIdsFromAssignments(assignments)).toBe(true);
        expect(assignments.work.tabs[0].tabId).toBeUndefined();
        expect(isTabInWorkspace(homeTab, "work", assignments)).toBe(false);
        expect(isTabInWorkspace(homeTab, "home", assignments)).toBe(true);
        expect(stripTabIdsFromAssignments(assignments)).toBe(false);
    });
});

describe("duplicate URLs across General and custom workspaces", () => {
    const workTab = { id: 10, url: "https://example.com/", title: "Example", index: 0, pinned: false } as Tab;
    const generalTab = { id: 20, url: "https://example.com/", title: "Example", index: 1, pinned: false } as Tab;
    const items: CombinedItem[] = [
        { type: ItemType.REGULAR, data: workTab, index: 0, dndId: "regular-10" },
        { type: ItemType.REGULAR, data: generalTab, index: 1, dndId: "regular-20" },
    ];
    const assignments: WorkspaceAssignments = {
        work: { groups: [], tabs: [{ url: "https://example.com/", title: "Example", index: 0, tabId: 10 }] },
    };

    it("keeps a second tab with the same URL visible in General", () => {
        const inGeneral = filterItemsByWorkspace(items, workspaces[0], assignments, workspaces);
        const inWork = filterItemsByWorkspace(items, workspaces[1], assignments, workspaces);

        expect(inWork.map((i) => (i.data as Tab).id)).toEqual([10]);
        expect(inGeneral.map((i) => (i.data as Tab).id)).toEqual([20]);
    });

    it("identifies General as the workspace for the unassigned duplicate tab", async () => {
        vi.stubGlobal("chrome", { tabGroups: { TAB_GROUP_ID_NONE: -1 } });
        try {
            const wsForWork = await findWorkspaceForActiveTab(
                { id: 10, url: "https://example.com/", groupId: -1 } as chrome.tabs.Tab,
                assignments,
                workspaces
            );
            const wsForGeneral = await findWorkspaceForActiveTab(
                { id: 20, url: "https://example.com/", groupId: -1 } as chrome.tabs.Tab,
                assignments,
                workspaces
            );

            expect(wsForWork?.id).toBe("work");
            expect(wsForGeneral?.id).toBe("general");
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("gives distinct tabs to two custom workspaces with the same URL after tabId stripping", () => {
        const stripped: WorkspaceAssignments = {
            work: { groups: [], tabs: [{ url: "https://example.com/", title: "Example", index: 0 }] },
            home: { groups: [], tabs: [{ url: "https://example.com/", title: "Example", index: 2 }] },
        };
        const openTabs = [
            { id: 101, url: "https://example.com/", title: "Example", index: 0, groupId: -1 },
            { id: 102, url: "https://example.com/", title: "Example", index: 2, groupId: -1 },
        ] as chrome.tabs.Tab[];

        const reconciled = reconcileWorkspaceAssignmentsForWindow(stripped, openTabs, []);
        expect(reconciled.work.tabs.map((t) => t.tabId)).toEqual([101]);
        expect(reconciled.home.tabs.map((t) => t.tabId)).toEqual([102]);
    });

    it("does not steal General's duplicate tab when Work's tab is closed", () => {
        const remainingTabs = [{ id: 20, url: "https://example.com/", title: "Example", index: 0, groupId: -1 }] as chrome.tabs.Tab[];
        const reconciled = reconcileWorkspaceAssignmentsForWindow(assignments, remainingTabs, []);
        expect(reconciled.work.tabs).toEqual([]);
    });
});

describe("stale tab ID cleanup on extension update", () => {
    it("strips mismatched or missing tabIds while preserving valid same-session tabIds", () => {
        const allAssignments = {
            1: {
                work: {
                    groups: [],
                    tabs: [
                        { url: "https://work.example/", title: "Work", index: 0, tabId: 5 },
                        { url: "https://valid.example/", title: "Valid", index: 1, tabId: 7 },
                    ],
                },
            },
        };
        const openTabs = [
            { id: 5, windowId: 1, url: "https://home.example/" },
            { id: 7, windowId: 1, url: "https://valid.example/" },
        ];

        expect(stripStaleTabIdsAgainstOpenTabs(allAssignments, openTabs)).toBe(true);
        expect(allAssignments[1].work.tabs[0].tabId).toBeUndefined();
        expect(allAssignments[1].work.tabs[1].tabId).toBe(7);
        expect(stripStaleTabIdsAgainstOpenTabs(allAssignments, openTabs)).toBe(false);
    });
});
