import { describe, expect, it } from "vitest";
import { stripTabIdsFromAssignments } from "@/utils/workspaces/workspaceMigration";
import { isTabInWorkspace } from "@/utils/workspaces/workspaceFilter";
import { WorkspaceAssignments } from "@/types/Workspace";
import { Tab } from "@/types/Tab";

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
