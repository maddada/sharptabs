import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/stores/premiumStore", () => ({
    usePremiumStatus: () => ({ isPremium: false, loading: false }),
}));
import { TooltipProvider } from "@/components/ui/tooltip";
import { AddToGroupDialog } from "@/components/dialogs/AddToGroupDialog";
import { RenameGroupDialog } from "@/components/dialogs/RenameGroupDialog";
import { handleAutoOrganize } from "@/components/tabs-manager/helpers/handleAutoOrganize";
import { handleDeleteUselessTabs } from "@/components/tabs-manager/helpers/handleDeleteUselessTabs";
import { AiFeaturesSection } from "@/pages/settings/sections/AiFeaturesSection";
import { useAuthStore } from "@/stores/authStore";
import { useSelectionStore } from "@/stores/selectionStore";
import { defaultSettings, useSettingsStore } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { useTabsStore } from "@/stores/tabsStore";
import { Tab } from "@/types/Tab";
import { TabGroup } from "@/types/TabGroup";
import {
    ChromeLanguageModelApi,
    deleteUselessTabsWithChromeAi,
    downloadChromeBuiltInAiModel,
    getChromeBuiltInAiAvailability,
    nameGroupWithChromeAi,
    organizeTabsWithChromeAi,
    promptOrganizeTabsWithChromeAi,
} from "@/utils/ai/chromeBuiltInAi";
import { getUnavailableAiMessage, resolveAiProvider } from "@/utils/ai/resolveAiProvider";
import {
    AiTabInput,
    buildProgrammaticTabBatches,
    consolidateAutoOrganizeGroups,
    consolidatePromptOrganizeGroups,
    consolidateUselessTabGroups,
    extractActualTabUrl,
    formatGroupName,
    getDomainKey,
    prepareTabsForAi,
} from "@/utils/ai/tabBatching";

function makeRealisticTabs(count = 45): AiTabInput[] {
    const base: AiTabInput[] = [
        // 9 GitHub tabs across 2 repos
        { id: 1, title: "maddada/sharptabs: Issue #3 workspaces", url: "https://github.com/maddada/sharptabs/issues/3" },
        { id: 2, title: "maddada/sharptabs: Issue #7 scroll wheel", url: "https://github.com/maddada/sharptabs/issues/7" },
        { id: 3, title: "maddada/sharptabs: Pull Requests", url: "https://github.com/maddada/sharptabs/pulls" },
        { id: 4, title: "maddada/sharptabs: Actions", url: "https://github.com/maddada/sharptabs/actions" },
        { id: 5, title: "maddada/sharptabs: Releases", url: "https://github.com/maddada/sharptabs/releases" },
        { id: 6, title: "facebook/react: React Compiler RFC", url: "https://github.com/facebook/react/issues/101" },
        { id: 7, title: "facebook/react: Hooks Guide", url: "https://github.com/facebook/react/blob/main/README.md" },
        { id: 8, title: "facebook/react: Releases", url: "https://github.com/facebook/react/releases" },
        { id: 9, title: "facebook/react: PR #29001", url: "https://github.com/facebook/react/pull/29001" },
        // 8 YouTube tabs (music + coding)
        { id: 10, title: "Lo-fi beats to code to - YouTube", url: "https://www.youtube.com/watch?v=music1" },
        { id: 11, title: "Ambient Piano Mix - YouTube", url: "https://youtu.be/music2" },
        { id: 12, title: "Synthwave Radio - YouTube", url: "https://www.youtube.com/watch?v=music3" },
        { id: 13, title: "Jazz Instrumental - YouTube", url: "https://m.youtube.com/watch?v=music4" },
        { id: 14, title: "TypeScript 5.8 Deep Dive - YouTube", url: "https://www.youtube.com/watch?v=ts1" },
        { id: 15, title: "Chrome Prompt API Tutorial - YouTube", url: "https://www.youtube.com/watch?v=chromeai" },
        { id: 16, title: "React 19 Compiler Explained - YouTube", url: "https://www.youtube.com/watch?v=react19" },
        { id: 17, title: "Tailwind CSS Tips - YouTube", url: "https://www.youtube.com/watch?v=tw1" },
        // 5 Google Docs tabs
        { id: 18, title: "Q4 Roadmap - Google Docs", url: "https://docs.google.com/document/d/roadmap" },
        { id: 19, title: "Release 3.4 Checklist - Google Docs", url: "https://docs.google.com/document/d/release34" },
        { id: 20, title: "Design Notes - Google Docs", url: "https://docs.google.com/document/d/design" },
        { id: 21, title: "Meeting Minutes - Google Docs", url: "https://docs.google.com/document/d/minutes" },
        { id: 22, title: "User Feedback Summary - Google Docs", url: "https://docs.google.com/document/d/feedback" },
        // 4 Gmail tabs
        { id: 23, title: "Inbox (12) - Gmail", url: "https://mail.google.com/mail/u/0/#inbox" },
        { id: 24, title: "Chrome Web Store Review - Gmail", url: "https://mail.google.com/mail/u/0/#inbox/abc" },
        { id: 25, title: "Flight Confirmation - Gmail", url: "https://mail.google.com/mail/u/0/#inbox/def" },
        { id: 26, title: "Sent Mail - Gmail", url: "https://mail.google.com/mail/u/0/#sent" },
        // 3 Reddit tabs
        { id: 27, title: "r/reactjs: Best tab managers?", url: "https://www.reddit.com/r/reactjs/comments/1" },
        { id: 28, title: "r/typescript: Satisfies operator", url: "https://old.reddit.com/r/typescript/comments/2" },
        { id: 29, title: "r/chrome_extensions: Prompt API", url: "https://www.reddit.com/r/chrome_extensions/comments/3" },
        // 3 Amazon tabs
        { id: 30, title: "USB-C Hub - Amazon", url: "https://www.amazon.com/dp/B001" },
        { id: 31, title: "Mechanical Keyboard - Amazon", url: "https://www.amazon.com/dp/B002" },
        { id: 32, title: "Monitor Arm - Amazon", url: "https://www.amazon.com/dp/B003" },
        // 3 Wikipedia tabs
        { id: 33, title: "Vitest - Wikipedia", url: "https://en.wikipedia.org/wiki/Vitest" },
        { id: 34, title: "WebAssembly - Wikipedia", url: "https://en.wikipedia.org/wiki/WebAssembly" },
        { id: 35, title: "JSON Schema - Wikipedia", url: "https://en.wikipedia.org/wiki/JSON_Schema" },
        // 10 mixed singleton tabs (including a suspended wrapper URL and a Google search)
        {
            id: 36,
            title: "Suspended Stripe Dashboard",
            url: "chrome-extension://abcdef/suspended.html#ttl=Stripe&url=https%3A%2F%2Fdashboard.stripe.com%2Fpayments",
        },
        { id: 37, title: "Figma - Sharp Tabs UI", url: "https://www.figma.com/file/123/SharpTabs" },
        { id: 38, title: "Notion - Personal Wiki", url: "https://www.notion.so/workspace/home" },
        { id: 39, title: "Hacker News", url: "https://news.ycombinator.com/" },
        { id: 40, title: "StackOverflow - Vite config", url: "https://stackoverflow.com/questions/12345" },
        { id: 41, title: "Vercel Deployments", url: "https://vercel.com/dashboard" },
        { id: 42, title: "Linear Issues", url: "https://linear.app/team/issues" },
        { id: 43, title: "Localhost Dev Server", url: "http://localhost:5173/dashboard" },
        { id: 44, title: "react compiler - Google Search", url: "https://www.google.com/search?q=react+compiler&oq=react" },
        { id: 45, title: "404 Not Found", url: "https://broken.example.com/missing" },
    ];

    if (count <= base.length) return base.slice(0, count);

    const extra: AiTabInput[] = [...base];
    const domains = ["github.com", "youtube.com", "docs.google.com", "reddit.com", "medium.com", "dev.to", "bbc.co.uk", "linear.app"];
    for (let id = base.length + 1; id <= count; id++) {
        const domain = domains[id % domains.length];
        extra.push({
            id,
            title: `Topic ${id % 11} article on ${domain}`,
            url: `https://www.${domain}/section-${id % 4}/item-${id}`,
        });
    }
    return extra;
}

function stubLanguageModel(api: Partial<ChromeLanguageModelApi>) {
    vi.stubGlobal("LanguageModel", api);
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useSettingsStore.setState({ settings: defaultSettings });
    useAuthStore.setState({ user: null });
    useTabsStore.setState({ pinnedTabs: [], regularTabs: [], tabGroups: [] });
    useTabManagerStore.setState({
        autoOrganizeGroups: [],
        isAutoOrganizeDialogOpen: false,
        isAutoOrganizeLoading: false,
        deleteUselessTabsGroups: [],
        isDeleteUselessTabsDialogOpen: false,
        isDeleteUselessTabsLoading: false,
        isRenameModalOpen: false,
        activeTabGroup: null,
    });
    useSelectionStore.setState({ selectedTabIds: new Set(), selectedTabs: [] });
});

describe("Programmatic tab batching and consolidation", () => {
    it("unwraps suspended extension URLs and distinguishes key Google/YouTube subdomains", () => {
        expect(extractActualTabUrl("chrome-extension://xyz/suspended.html#ttl=Test&url=https%3A%2F%2Fdocs.google.com%2Fdoc%2F1")).toBe(
            "https://docs.google.com/doc/1"
        );
        expect(getDomainKey("https://docs.google.com/document/d/1")).toBe("docs.google.com");
        expect(getDomainKey("https://mail.google.com/mail/u/0/")).toBe("mail.google.com");
        expect(getDomainKey("https://youtu.be/abc")).toBe("youtube.com");
        expect(getDomainKey("https://m.youtube.com/watch?v=1")).toBe("youtube.com");
        expect(getDomainKey("https://www.bbc.co.uk/news/tech")).toBe("bbc.co.uk");
        expect(getDomainKey("http://localhost:3000/app")).toBe("localhost");
    });

    it("keeps same-domain clusters intact inside token-safe batches for 45 realistic tabs", () => {
        const tabs = makeRealisticTabs(45);
        const prepared = prepareTabsForAi(tabs);
        const batches = buildProgrammaticTabBatches(prepared, { maxBatchSize: 12, maxBatchChars: 2200 });

        expect(batches.length).toBeGreaterThanOrEqual(4);
        expect(batches.length).toBeLessThanOrEqual(6);

        const seenIds = new Set<number>();
        for (const batch of batches) {
            expect(batch.length).toBeLessThanOrEqual(12);
            const chars = batch.reduce((sum, t) => sum + t.line.length + 1, 0);
            expect(chars).toBeLessThanOrEqual(2200);
            for (const tab of batch) {
                expect(seenIds.has(tab.id)).toBe(false);
                seenIds.add(tab.id);
            }
        }
        expect(seenIds.size).toBe(45);

        // Every cluster with <= 12 tabs stays inside a single batch (no domain fragmentation).
        for (const domain of ["github.com", "youtube.com", "docs.google.com", "mail.google.com", "reddit.com", "amazon.com", "wikipedia.org"]) {
            const batchesWithDomain = batches.filter((b) => b.some((t) => t.domainKey === domain));
            expect(batchesWithDomain).toHaveLength(1);
        }
    });

    it("splits oversized single-domain clusters evenly by path coherence", () => {
        const githubTabs: AiTabInput[] = [
            ...Array.from({ length: 6 }, (_, i) => ({
                id: i + 1,
                title: `SharpTabs issue ${i + 1}`,
                url: `https://github.com/maddada/sharptabs/issues/${i + 1}`,
            })),
            ...Array.from({ length: 6 }, (_, i) => ({
                id: i + 7,
                title: `React PR ${i + 1}`,
                url: `https://github.com/facebook/react/pull/${i + 1}`,
            })),
            ...Array.from({ length: 6 }, (_, i) => ({
                id: i + 13,
                title: `Next.js issue ${i + 1}`,
                url: `https://github.com/vercel/next.js/issues/${i + 1}`,
            })),
        ];

        const prepared = prepareTabsForAi(githubTabs);
        const batches = buildProgrammaticTabBatches(prepared, { maxBatchSize: 12 });

        // 18 tabs split evenly into 2 batches of 9 instead of unbalanced 12 + 6.
        expect(batches).toHaveLength(2);
        expect(batches[0]).toHaveLength(9);
        expect(batches[1]).toHaveLength(9);

        // Tabs from facebook/react (sorted first) are all together in batch 0.
        const reactBatchIndices = batches
            .map((b, idx) => (b.some((t) => t.pathHint.startsWith("facebook/react")) ? idx : -1))
            .filter((idx) => idx !== -1);
        expect(reactBatchIndices).toEqual([0]);
    });

    it("scales cleanly to 150 tabs with 100% coverage and strict batch limits", () => {
        const tabs = makeRealisticTabs(150);
        const prepared = prepareTabsForAi(tabs);
        const batches = buildProgrammaticTabBatches(prepared, { maxBatchSize: 12, maxBatchChars: 2200 });

        const allIds = batches.flatMap((b) => b.map((t) => t.id));
        expect(allIds).toHaveLength(150);
        expect(new Set(allIds).size).toBe(150);
        for (const batch of batches) {
            expect(batch.length).toBeLessThanOrEqual(12);
        }
    });

    it("merges variants, recovers omitted tabs, splits oversized groups, and puts Other last", () => {
        const tabs = makeRealisticTabs(22);
        const prepared = prepareTabsForAi(tabs);

        const rawBatchGroups = [
            // Case + plural variant + oversized YouTube group (8 tabs across 2 batches)
            { name: "YouTube Video", color: "grey" as const, tabIds: [10, 11, 12, 13] },
            { name: "youtube videos", color: "red" as const, tabIds: [14, 15, 16, 17] },
            // GitHub tabs 1-4 grouped; tab 5 omitted -> should attach to GitHub!
            { name: "GitHub", color: "grey" as const, tabIds: [1, 2, 3, 4] },
            // Tabs 18, 19, 20 omitted -> same domain docs.google.com -> should auto-form "Google Docs" group!
            // Misc alias should normalize into "Other"
            { name: "Misc", color: "blue" as const, tabIds: [6] },
            // Duplicate tab 1 should be ignored on second appearance
            { name: "React", color: "cyan" as const, tabIds: [1, 7, 8, 9] },
        ];

        const result = consolidateAutoOrganizeGroups(rawBatchGroups, prepared, { maxGroupSize: 7 });

        // Every single tab 1..22 accounted for exactly once
        const assignedIds = result.flatMap((g) => g.tabIds);
        expect(assignedIds).toHaveLength(22);
        expect(new Set(assignedIds).size).toBe(22);

        // Oversized 8-tab YouTube group split into <= 7-tab chunks, both <= 14 chars and red
        const ytGroups = result.filter((g) => g.name.startsWith("YouTube"));
        expect(ytGroups.length).toBe(2);
        for (const g of ytGroups) {
            expect(g.tabIds.length).toBeLessThanOrEqual(7);
            expect(g.name.length).toBeLessThanOrEqual(14);
            expect(g.color).toBe("red");
        }

        // Omitted GitHub tab 5 attached to existing GitHub group
        const ghGroup = result.find((g) => g.name === "GitHub");
        expect(ghGroup?.tabIds).toContain(5);

        // Omitted Google Docs tabs 18..22 recovered as "Google Docs" (blue)
        const docsGroup = result.find((g) => g.name === "Google Docs");
        expect(docsGroup?.tabIds.sort((a, b) => a - b)).toEqual([18, 19, 20, 21, 22]);
        expect(docsGroup?.color).toBe("blue");

        // "Other" is always last and grey
        expect(result[result.length - 1].name).toBe("Other");
        expect(result[result.length - 1].color).toBe("grey");
    });

    it("formats long group names cleanly at word boundaries within 14 chars and strips trailing dashes", () => {
        expect(formatGroupName("  YouTube Coding Tutorials  ")).toBe("YouTube Coding");
        expect(formatGroupName("Google Docs - Error")).toBe("Google Docs");
        expect(formatGroupName("YouTube -")).toBe("YouTube");
        expect(formatGroupName("Miscellaneous")).toBe("Other");
        expect(formatGroupName('"React Docs"')).toBe("React Docs");
    });

    it("merges near-duplicate groups across batches and folds excessive 1-tab islands into Other", () => {
        const tabs = makeRealisticTabs(15);
        const prepared = prepareTabsForAi(tabs);

        const rawGroups = [
            // Near-duplicates on github.com: "SharpTabs" (3) + "SharpTabs PRs" (2)
            { name: "SharpTabs", color: "grey" as const, tabIds: [1, 2, 3] },
            { name: "SharpTabs PRs", color: "grey" as const, tabIds: [4, 5] },
            // 1-tab group on github.com (tab 6) + multi-tab React on github.com (7,8,9)
            { name: "React", color: "cyan" as const, tabIds: [7, 8, 9] },
            { name: "React RFC", color: "blue" as const, tabIds: [6] },
            // Two separate 1-tab groups on youtube.com (10, 11) -> should merge into YouTube (2)!
            { name: "Lo-fi", color: "red" as const, tabIds: [10] },
            { name: "Piano", color: "red" as const, tabIds: [11] },
            // Multi-tab YouTube (12, 13, 14, 15) -> absorbs singletons into YouTube!
            { name: "YouTube -", color: "red" as const, tabIds: [12, 13, 14, 15] },
        ];

        const result = consolidateAutoOrganizeGroups(rawGroups, prepared, { maxGroupSize: 7 });
        expect(result.find((g) => g.name === "SharpTabs")?.tabIds.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
        expect(result.find((g) => g.name === "React")?.tabIds.sort((a, b) => a - b)).toEqual([6, 7, 8, 9]);
        expect(result.find((g) => g.name === "YouTube")?.tabIds.sort((a, b) => a - b)).toEqual([10, 11, 12, 13, 14, 15]);
        expect(result).toHaveLength(3);
    });

    it("guards Auto Clean against false positives on normal pages and routes search pages accurately", () => {
        const tabs = prepareTabsForAi([
            { id: 1, title: "JSON - Wikipedia", url: "https://en.wikipedia.org/wiki/JSON" },
            { id: 2, title: "StackOverflow: Vite HMR", url: "https://stackoverflow.com/questions/123" },
            { id: 3, title: "vitest mock - Google Search", url: "https://www.google.com/search?q=vitest+mock" },
            { id: 4, title: "404 Not Found", url: "https://old.example.com/missing" },
            { id: 5, title: "Sign in", url: "https://portal.example.com/login" },
        ]);
        const tabsById = new Map(tabs.map((t) => [t.id, t]));

        const cleaned = consolidateUselessTabGroups(
            [
                // Model misclassified Google Search as Error pages and flagged Wikipedia + StackOverflow
                { reason: "Error pages", tabIds: [3, 4] },
                { reason: "Old search results", tabIds: [1, 2] },
                { reason: "Login pages", tabIds: [5] },
            ],
            new Set([1, 2, 3, 4, 5]),
            tabsById
        );

        expect(cleaned).toEqual([
            { reason: "Error pages", tabIds: [4] },
            { reason: "Old search results", tabIds: [3] },
            { reason: "Login pages", tabIds: [5] },
        ]);
    });

    it("consolidates prompt-organize without inventing groups for unmatched tabs", () => {
        const tabs = makeRealisticTabs(20);
        const prepared = prepareTabsForAi(tabs);
        const merged = consolidatePromptOrganizeGroups(
            [
                { name: "YouTube", color: "red", tabIds: [10, 11] },
                { name: "youtube", color: "red", tabIds: [14, 9999] },
            ],
            prepared
        );
        expect(merged).toEqual([{ name: "YouTube", color: "red", tabIds: [10, 11, 14] }]);
    });

    it("consolidates auto-clean reasons in canonical order across batches", () => {
        const merged = consolidateUselessTabGroups(
            [
                { reason: "auth login page", tabIds: [5, 6] },
                { reason: "404 error", tabIds: [2] },
                { reason: "google search results", tabIds: [9] },
                { reason: "Login pages", tabIds: [6, 10, 999] },
                { reason: "blank tab", tabIds: [12] },
            ],
            new Set([1, 2, 5, 6, 9, 10, 12])
        );
        expect(merged).toEqual([
            { reason: "Error pages", tabIds: [2] },
            { reason: "Old search results", tabIds: [9] },
            { reason: "Login pages", tabIds: [5, 6, 10] },
            { reason: "Other", tabIds: [12] },
        ]);
    });
});

describe("Chrome Built-in AI runtime and multi-batch resilience", () => {
    it("detects availability states and reports download progress accurately", async () => {
        expect(await getChromeBuiltInAiAvailability()).toBe("unavailable");

        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn(),
        });
        expect(await getChromeBuiltInAiAvailability()).toBe("available");

        const destroy = vi.fn();
        const availability = vi.fn().mockResolvedValue("available");
        stubLanguageModel({
            availability,
            create: vi.fn().mockImplementation(async (opts?: { monitor?: (m: { addEventListener: (t: string, cb: (e: { loaded: number; total?: number }) => void) => void }) => void }) => {
                const listeners: Array<(e: { loaded: number; total?: number }) => void> = [];
                opts?.monitor?.({
                    addEventListener: (_type: string, cb: (e: { loaded: number; total?: number }) => void) => {
                        listeners.push(cb);
                    },
                });
                listeners.forEach((fn) => fn({ loaded: 0.25 }));
                listeners.forEach((fn) => fn({ loaded: 75, total: 100 }));
                return { prompt: vi.fn(), destroy };
            }),
        });

        const percents: number[] = [];
        const status = await downloadChromeBuiltInAiModel((p) => percents.push(p));
        expect(status).toBe("available");
        expect(percents).toEqual([25, 75, 100]);
        expect(destroy).toHaveBeenCalledTimes(1);
    });

    it("batches 40 tabs across fresh cloned sessions, forwards group names, retries malformed JSON, and recovers partial drops", async () => {
        const tabs = makeRealisticTabs(40);
        const promptsSeen: string[] = [];
        const destroyedSessions: string[] = [];
        let batchCall = 0;

        const makeSession = (label: string) => ({
            prompt: vi.fn().mockImplementation(async (promptText: string) => {
                promptsSeen.push(promptText);
                batchCall++;

                // Parse tab IDs present in this batch prompt
                const ids = [...promptText.matchAll(/^(\d+)\s+\|/gm)].map((m) => Number(m[1]));

                // Simulate realistic Nano hiccup on very first attempt: truncated invalid JSON -> must retry on fresh clone!
                if (batchCall === 1) {
                    return '{"groups":[{"name":"Broken';
                }

                // Simulate messy small-model quirks: markdown fence, stringified IDs, hallucinated ID 99999, and 1 dropped tab
                const keptIds = ids.slice(0, Math.max(1, ids.length - 1));
                const firstHalf = keptIds.slice(0, Math.ceil(keptIds.length / 2));
                const secondHalf = keptIds.slice(Math.ceil(keptIds.length / 2));

                const groups = [
                    { name: "Dev Work", color: "blue", tabIds: firstHalf.map((id) => String(id)) },
                    ...(secondHalf.length > 0 ? [{ name: "Media & Docs", color: "red", tabIds: [...secondHalf, 99999] }] : []),
                ];
                return `\`\`\`json\n${JSON.stringify({ groups })}\n\`\`\``;
            }),
            clone: vi.fn().mockImplementation(async () => makeSession(`clone-${promptsSeen.length + 1}`)),
            destroy: vi.fn().mockImplementation(() => {
                destroyedSessions.push(label);
            }),
        });

        const baseSession = makeSession("base");
        const createMock = vi.fn().mockResolvedValue(baseSession);
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: createMock,
        });

        const progressEvents: Array<[number, number]> = [];
        const result = await organizeTabsWithChromeAi(tabs, {
            customPrompt: "Keep dev repos tidy",
            onProgress: (done, total) => progressEvents.push([done, total]),
        });

        // Batched into multiple chunks; retried batch 1 on a fresh clone
        expect(baseSession.clone).toHaveBeenCalledTimes(progressEvents.length + 1);
        expect(promptsSeen[0]).toContain("Keep dev repos tidy");
        // Batch 2+ received existing group names from Batch 1
        expect(promptsSeen[promptsSeen.length - 1]).toContain("Dev Work");

        // All 40 tabs accounted for, zero hallucinated IDs, zero duplicates
        const allIds = result.flatMap((g) => g.tabIds);
        expect(allIds).toHaveLength(40);
        expect(new Set(allIds).size).toBe(40);
        expect(allIds).not.toContain(99999);

        // Every created session (clones + base) was destroyed
        expect(destroyedSessions).toContain("base");
        expect(destroyedSessions.length).toBe(progressEvents.length + 2);
        expect(progressEvents[progressEvents.length - 1][0]).toBe(progressEvents[progressEvents.length - 1][1]);
    });

    it("falls back cleanly when responseConstraint is rejected and supports tab_ids alias", async () => {
        const tabs = makeRealisticTabs(6);
        const promptFn = vi
            .fn()
            .mockRejectedValueOnce(new TypeError("Unsupported option"))
            .mockRejectedValueOnce(new TypeError("Unsupported constraint"))
            .mockResolvedValueOnce(JSON.stringify({ groups: [{ name: "GitHub", color: "grey", tab_ids: [1, 2, 3, 4, 5, 6] }] }));

        const cloneFn = vi.fn().mockResolvedValue({ prompt: promptFn, destroy: vi.fn() });
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn().mockResolvedValue({ prompt: promptFn, clone: cloneFn, destroy: vi.fn() }),
        });

        const groups = await organizeTabsWithChromeAi(tabs);
        expect(groups).toEqual([{ name: "GitHub", color: "grey", tabIds: [1, 2, 3, 4, 5, 6] }]);
        expect(promptFn).toHaveBeenCalledTimes(3);
    });

    it("batches Prompt to Organize and Auto Clean across 45 tabs cleanly", async () => {
        const tabs = makeRealisticTabs(45);
        const makeSession = () => ({
            prompt: vi.fn().mockImplementation(async (promptText: string) => {
                const lines = promptText.split("\n").filter((l) => /^\d+\s+\|/.test(l));
                if (promptText.includes("useless")) {
                    const errorIds = lines
                        .filter((l) => l.includes("404 Not Found"))
                        .map((l) => Number(l.split("|")[0].trim()));
                    const searchIds = lines
                        .filter((l) => l.includes("google.com/search"))
                        .map((l) => Number(l.split("|")[0].trim()));
                    return JSON.stringify({
                        groups: [
                            ...(errorIds.length > 0 ? [{ reason: "Error pages", tabIds: errorIds }] : []),
                            ...(searchIds.length > 0 ? [{ reason: "Old search results", tabIds: searchIds }] : []),
                        ],
                    });
                }
                const ytIds = lines
                    .filter((l) => l.includes("youtube.com") || l.includes("youtu.be"))
                    .map((l) => Number(l.split("|")[0].trim()));
                return JSON.stringify({
                    groups: ytIds.length > 0 ? [{ name: "YouTube", color: "red", tabIds: ytIds }] : [],
                });
            }),
            clone: vi.fn().mockImplementation(async () => makeSession()),
            destroy: vi.fn(),
        });

        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn().mockResolvedValue(makeSession()),
        });

        const promptGroups = await promptOrganizeTabsWithChromeAi(tabs, "Group all YouTube videos");
        expect(promptGroups).toHaveLength(1);
        expect(promptGroups[0].name).toBe("YouTube");
        expect(promptGroups[0].tabIds.sort((a, b) => a - b)).toEqual([10, 11, 12, 13, 14, 15, 16, 17]);

        const uselessGroups = await deleteUselessTabsWithChromeAi(tabs);
        expect(uselessGroups).toEqual([
            { reason: "Error pages", tabIds: [45] },
            { reason: "Old search results", tabIds: [44] },
        ]);
    });

    it("names a group via Chrome AI and destroys the session", async () => {
        const destroy = vi.fn();
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn().mockResolvedValue({
                prompt: vi.fn().mockResolvedValue(JSON.stringify({ name: "React Compiler Docs", color: "cyan" })),
                destroy,
            }),
        });

        const result = await nameGroupWithChromeAi(makeRealisticTabs(5));
        expect(result).toBe("React Compiler|cyan");
        expect(destroy).toHaveBeenCalledTimes(1);
    });
});

describe("AI provider resolution", () => {
    it("follows BYOK -> Premium -> Chrome AI (auto when ready) priority and respects toggle", async () => {
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn(),
        });

        expect(
            await resolveAiProvider({ isPremium: false, geminiApiKey: "AIzaKey", useChromeBuiltInAi: true })
        ).toEqual({ kind: "byok", apiKey: "AIzaKey" });

        expect(
            await resolveAiProvider({ isPremium: true, userEmail: "a@b.com", geminiApiKey: "", useChromeBuiltInAi: true })
        ).toEqual({ kind: "premium", email: "a@b.com" });

        expect(
            await resolveAiProvider({ isPremium: false, geminiApiKey: "", useChromeBuiltInAi: true })
        ).toEqual({ kind: "chrome", availability: "available" });

        expect(
            await resolveAiProvider({ isPremium: false, geminiApiKey: "", useChromeBuiltInAi: false })
        ).toEqual({ kind: "none", chromeAvailability: "available", reason: "disabled" });

        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("downloadable"),
            create: vi.fn(),
        });
        const downloadable = await resolveAiProvider({ isPremium: false, geminiApiKey: "", useChromeBuiltInAi: true });
        expect(downloadable).toEqual({ kind: "none", chromeAvailability: "downloadable", reason: "downloadable" });
        if (downloadable.kind === "none") {
            expect(getUnavailableAiMessage("AI Auto Group", downloadable)).toContain("one-time download");
        }
    });
});

describe("Chrome Built-in AI UI and handler integration", () => {
    it("shows Ready status in AiFeaturesSection and enables prompt textarea without an API key", async () => {
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn(),
        });

        render(
            <TooltipProvider>
                <AiFeaturesSection
                    settings={{ ...defaultSettings, geminiApiKey: "", useChromeBuiltInAi: true }}
                    updateSetting={vi.fn()}
                    updateSettings={vi.fn()}
                    isPremium={false}
                    debouncedUpdateAutoOrganizePrompt={vi.fn()}
                />
            </TooltipProvider>
        );

        await waitFor(() => {
            expect(screen.getByText("Ready")).toBeInTheDocument();
        });
        expect(screen.getByPlaceholderText("Enter your custom prompt here")).not.toBeDisabled();
    });

    it("lets the user download Chrome AI from Settings and re-enables forced-off switches on completion", async () => {
        let currentStatus = "downloadable";
        stubLanguageModel({
            availability: vi.fn().mockImplementation(async () => currentStatus),
            create: vi.fn().mockImplementation(async (opts?: { monitor?: (m: { addEventListener: (t: string, cb: (e: { loaded: number; total?: number }) => void) => void }) => void }) => {
                opts?.monitor?.({
                    addEventListener: (_t: string, cb: (e: { loaded: number; total?: number }) => void) => cb({ loaded: 0.6 }),
                });
                currentStatus = "available";
                return { prompt: vi.fn(), destroy: vi.fn() };
            }),
        });

        const updateSetting = vi.fn();
        const updateSettings = vi.fn();
        render(
            <TooltipProvider>
                <AiFeaturesSection
                    settings={{
                        ...defaultSettings,
                        geminiApiKey: "",
                        useChromeBuiltInAi: true,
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

        const downloadBtn = await screen.findByRole("button", { name: /Download Chrome AI Model/i });
        fireEvent.click(downloadBtn);

        await waitFor(() => {
            expect(updateSettings).toHaveBeenCalledWith({
                useChromeBuiltInAi: true,
                aiAutoCleaner: true,
                aiAutoGroupNaming: true,
                aiPromptToOrganize: true,
                aiAutoOrganizeTabs: true,
            });
        });
        expect(screen.getByText("Ready")).toBeInTheDocument();
    });

    it("runs handleAutoOrganize and handleDeleteUselessTabs end-to-end with Chrome AI and no key", async () => {
        const tabs = [
            ...makeRealisticTabs(5),
            { id: 6, title: "404 Not Found", url: "https://broken.example.com/missing" },
        ].map((t, index) => ({
            ...t,
            index,
            pinned: false,
            groupId: -1,
        })) as Tab[];
        useTabsStore.setState({ regularTabs: tabs, pinnedTabs: [], tabGroups: [] });
        useSettingsStore.setState({ settings: { ...defaultSettings, geminiApiKey: "", useChromeBuiltInAi: true } });

        const makeSession = () => ({
            prompt: vi.fn().mockImplementation(async (text: string) => {
                if (text.includes("useless")) {
                    return JSON.stringify({ groups: [{ reason: "Error pages", tabIds: [6] }] });
                }
                return JSON.stringify({
                    groups: [
                        { name: "SharpTabs", color: "blue", tabIds: [1, 2, 3, 4, 5] },
                        { name: "Errors", color: "red", tabIds: [6] },
                    ],
                });
            }),
            clone: vi.fn().mockImplementation(async () => makeSession()),
            destroy: vi.fn(),
        });

        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn().mockResolvedValue(makeSession()),
        });

        await handleAutoOrganize(false, null, "");
        expect(useTabManagerStore.getState().isAutoOrganizeDialogOpen).toBe(true);
        expect(useTabManagerStore.getState().autoOrganizeGroups).toHaveLength(2);

        await handleDeleteUselessTabs(false, null, "");
        expect(useTabManagerStore.getState().isDeleteUselessTabsDialogOpen).toBe(true);
        expect(useTabManagerStore.getState().deleteUselessTabsGroups).toEqual([{ reason: "Error pages", tabIds: [6] }]);
    });

    it("auto-names groups in AddToGroupDialog and RenameGroupDialog via Chrome AI without triggering downloads", async () => {
        vi.stubGlobal("chrome", {
            windows: {
                getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
                getAll: vi.fn().mockResolvedValue([{ id: 1 }]),
            },
            tabGroups: {
                query: vi.fn().mockResolvedValue([]),
                update: vi.fn().mockResolvedValue(undefined),
            },
        });

        const createWhenDownloadable = vi.fn();
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("downloadable"),
            create: createWhenDownloadable,
        });

        useSelectionStore.setState({
            selectedTabIds: new Set([1]),
            selectedTabs: [{ id: 1, title: "React Docs", url: "https://react.dev", index: 0, pinned: false, groupId: -1 } as Tab],
        });

        const { unmount } = render(
            <TooltipProvider>
                <AddToGroupDialog isOpen={true} onClose={vi.fn()} />
            </TooltipProvider>
        );
        await waitFor(() => {
            expect(screen.getByPlaceholderText("Group Name")).toBeInTheDocument();
        });
        expect(createWhenDownloadable).not.toHaveBeenCalled();
        unmount();

        // Now mark Chrome AI available -> AddToGroupDialog populates placeholder automatically
        stubLanguageModel({
            availability: vi.fn().mockResolvedValue("available"),
            create: vi.fn().mockResolvedValue({
                prompt: vi.fn().mockResolvedValue(JSON.stringify({ name: "React Docs", color: "cyan" })),
                destroy: vi.fn(),
            }),
        });

        const { unmount: unmount2 } = render(
            <TooltipProvider>
                <AddToGroupDialog isOpen={true} onClose={vi.fn()} />
            </TooltipProvider>
        );
        await waitFor(() => {
            expect(screen.getByPlaceholderText("React Docs")).toBeInTheDocument();
        });
        unmount2();

        // RenameGroupDialog shows sparkle button and fills AI name on click
        useTabManagerStore.setState({
            isRenameModalOpen: true,
            activeTabGroup: {
                id: 5,
                title: "Old Name",
                color: "blue",
                index: 0,
                tabs: [{ id: 1, title: "React Docs", url: "https://react.dev", index: 0, pinned: false, groupId: 5 } as Tab],
            } as TabGroup,
        });

        render(
            <TooltipProvider>
                <RenameGroupDialog />
            </TooltipProvider>
        );
        const sparkleBtn = await screen.findByTitle("Generate group name");
        fireEvent.click(sparkleBtn);

        await waitFor(() => {
            expect(screen.getByDisplayValue("React Docs")).toBeInTheDocument();
        });
    });
});
