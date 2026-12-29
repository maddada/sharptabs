import { ColorEnum } from "@/types/TabGroup";

export interface AiTabInput {
    id: number;
    title: string;
    url: string;
}

export interface PreparedAiTab extends AiTabInput {
    actualUrl: string;
    hostname: string;
    domainKey: string;
    pathHint: string;
    compactUrl: string;
    line: string;
}

export interface SuggestedTabGroup {
    name: string;
    color: ColorEnum;
    tabIds: number[];
}

export interface SuggestedUselessGroup {
    reason: string;
    tabIds: number[];
}

export const ALLOWED_GROUP_COLORS: readonly ColorEnum[] = [
    "blue",
    "cyan",
    "green",
    "orange",
    "pink",
    "purple",
    "red",
    "yellow",
    "grey",
] as const;

const ALLOWED_COLOR_SET = new Set<string>(ALLOWED_GROUP_COLORS);

const DISTINCT_SUBDOMAIN_HOSTS = new Set([
    "docs.google.com",
    "mail.google.com",
    "drive.google.com",
    "calendar.google.com",
    "meet.google.com",
    "maps.google.com",
    "sheets.google.com",
    "slides.google.com",
    "keep.google.com",
    "photos.google.com",
    "translate.google.com",
    "aistudio.google.com",
    "console.cloud.google.com",
    "music.youtube.com",
    "studio.youtube.com",
    "aws.amazon.com",
    "console.aws.amazon.com",
    "outlook.live.com",
    "outlook.office.com",
    "teams.microsoft.com",
]);

const TWO_PART_TLDS = new Set([
    "co.uk",
    "org.uk",
    "ac.uk",
    "gov.uk",
    "com.au",
    "net.au",
    "org.au",
    "co.jp",
    "ne.jp",
    "or.jp",
    "com.br",
    "co.nz",
    "co.in",
    "com.mx",
    "com.sg",
    "co.kr",
    "com.tw",
    "com.hk",
    "co.za",
]);

const BRAND_COLORS: Record<string, ColorEnum> = {
    "youtube.com": "red",
    "youtu.be": "red",
    "music.youtube.com": "red",
    "netflix.com": "red",
    "asana.com": "red",
    "pinterest.com": "red",
    "reddit.com": "orange",
    "cloudflare.com": "orange",
    "stackoverflow.com": "orange",
    "news.ycombinator.com": "orange",
    "ycombinator.com": "orange",
    "amazon.com": "orange",
    "aws.amazon.com": "orange",
    "console.aws.amazon.com": "orange",
    "gitlab.com": "orange",
    "shopify.com": "green",
    "spotify.com": "green",
    "whatsapp.com": "green",
    "sheets.google.com": "green",
    "openai.com": "green",
    "chatgpt.com": "green",
    "figma.com": "purple",
    "twitch.tv": "purple",
    "discord.com": "purple",
    "slack.com": "purple",
    "linear.app": "purple",
    "stripe.com": "purple",
    "google.com": "blue",
    "docs.google.com": "blue",
    "drive.google.com": "blue",
    "calendar.google.com": "blue",
    "facebook.com": "blue",
    "linkedin.com": "blue",
    "twitter.com": "blue",
    "x.com": "blue",
    "react.dev": "cyan",
    "tailwindcss.com": "cyan",
    "mail.google.com": "red",
    "github.com": "grey",
    "notion.so": "grey",
    "wikipedia.org": "grey",
    "npmjs.com": "red",
    "vercel.com": "grey",
    "claude.ai": "orange",
    "anthropic.com": "orange",
};

const DOMAIN_DISPLAY_NAMES: Record<string, string> = {
    "youtube.com": "YouTube",
    "youtu.be": "YouTube",
    "music.youtube.com": "YT Music",
    "github.com": "GitHub",
    "gitlab.com": "GitLab",
    "reddit.com": "Reddit",
    "docs.google.com": "Google Docs",
    "sheets.google.com": "Google Sheets",
    "slides.google.com": "Google Slides",
    "mail.google.com": "Gmail",
    "drive.google.com": "Google Drive",
    "calendar.google.com": "Calendar",
    "maps.google.com": "Google Maps",
    "meet.google.com": "Google Meet",
    "google.com": "Google",
    "stackoverflow.com": "StackOverflow",
    "news.ycombinator.com": "Hacker News",
    "ycombinator.com": "Hacker News",
    "figma.com": "Figma",
    "notion.so": "Notion",
    "slack.com": "Slack",
    "discord.com": "Discord",
    "linear.app": "Linear",
    "x.com": "X / Twitter",
    "twitter.com": "Twitter",
    "linkedin.com": "LinkedIn",
    "wikipedia.org": "Wikipedia",
    "amazon.com": "Amazon",
    "aws.amazon.com": "AWS",
    "console.aws.amazon.com": "AWS",
    "spotify.com": "Spotify",
    "netflix.com": "Netflix",
    "twitch.tv": "Twitch",
    "chatgpt.com": "ChatGPT",
    "openai.com": "OpenAI",
    "claude.ai": "Claude",
    "npmjs.com": "npm",
    "vercel.com": "Vercel",
    "cloudflare.com": "Cloudflare",
    "shopify.com": "Shopify",
    "stripe.com": "Stripe",
    "localhost": "Local Dev",
};

const OTHER_GROUP_ALIASES = new Set(["other", "others", "misc", "miscellaneous", "uncategorized", "ungrouped", "general", "various"]);

const CANONICAL_USELESS_REASONS = [
    "Error pages",
    "Temporary pages",
    "Old search results",
    "Login pages",
    "Other",
] as const;

export function verifyAllowedGroupColor(color: string | undefined, fallback: ColorEnum = "blue"): ColorEnum {
    const normalized = color?.trim().toLowerCase() ?? "";
    if (ALLOWED_COLOR_SET.has(normalized)) {
        return normalized as ColorEnum;
    }
    return fallback;
}

export function extractActualTabUrl(rawUrl: string): string {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) return "";

    if (trimmed.startsWith("chrome-extension://") || trimmed.startsWith("extension://")) {
        if (trimmed.includes("&url=")) {
            const urlMatch = trimmed.match(/&url=([^&]*)/);
            if (urlMatch?.[1]) {
                try {
                    return decodeURIComponent(urlMatch[1]);
                } catch {
                    return urlMatch[1];
                }
            }
        }
        return "";
    }

    return trimmed;
}

export function getDomainKey(actualUrl: string): string {
    if (!actualUrl) return "other";

    try {
        const parsed = new URL(actualUrl);
        if (parsed.protocol === "chrome:" || parsed.protocol === "edge:" || parsed.protocol === "brave:" || parsed.protocol === "vivaldi:") {
            return `browser:${parsed.hostname || "internal"}`;
        }
        if (parsed.protocol === "file:") {
            return "local-file";
        }

        const rawHost = parsed.hostname.toLowerCase();
        if (!rawHost) return "other";
        if (rawHost === "localhost" || rawHost === "127.0.0.1" || rawHost === "::1") {
            return "localhost";
        }

        const host = rawHost.replace(/^(?:www|m|mobile|old)\./, "");
        if (DISTINCT_SUBDOMAIN_HOSTS.has(host)) {
            return host;
        }
        if (host === "youtu.be") {
            return "youtube.com";
        }

        const parts = host.split(".");
        if (parts.length <= 2) {
            return host;
        }

        const lastTwo = parts.slice(-2).join(".");
        if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
            return parts.slice(-3).join(".");
        }
        if (host === "news.ycombinator.com") {
            return "news.ycombinator.com";
        }
        return lastTwo;
    } catch {
        return "other";
    }
}

function buildCompactUrlAndPath(actualUrl: string): { hostname: string; pathHint: string; compactUrl: string } {
    if (!actualUrl) {
        return { hostname: "", pathHint: "", compactUrl: "No URL" };
    }

    try {
        const parsed = new URL(actualUrl);
        if (parsed.protocol === "chrome:" || parsed.protocol === "edge:" || parsed.protocol === "brave:" || parsed.protocol === "vivaldi:") {
            const internal = `${parsed.protocol}//${parsed.hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`;
            return {
                hostname: parsed.hostname,
                pathHint: parsed.hostname,
                compactUrl: internal.slice(0, 55),
            };
        }

        const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
        const segments = parsed.pathname
            .split("/")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 2);
        const pathHint = segments.join("/").toLowerCase();

        const queryHint =
            parsed.searchParams.get("q") ||
            parsed.searchParams.get("query") ||
            parsed.searchParams.get("search_query") ||
            parsed.searchParams.get("k") ||
            "";
        const pathPart = segments.length > 0 ? `/${segments.join("/")}` : "";
        const searchPart = queryHint ? `?q=${queryHint.slice(0, 24)}` : "";
        const compactUrl = `${hostname}${pathPart}${searchPart}`.slice(0, 58);

        return { hostname, pathHint, compactUrl };
    } catch {
        return {
            hostname: "",
            pathHint: "",
            compactUrl: actualUrl.slice(0, 58),
        };
    }
}

export function cleanTabTitle(title: string): string {
    return (title || "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\s+/g, " ")
        .replaceAll('"', "'")
        .trim()
        .slice(0, 48);
}

export function prepareTabsForAi(tabs: AiTabInput[]): PreparedAiTab[] {
    return tabs.map((tab) => {
        const actualUrl = extractActualTabUrl(tab.url);
        const domainKey = getDomainKey(actualUrl);
        const { hostname, pathHint, compactUrl } = buildCompactUrlAndPath(actualUrl);
        const title = cleanTabTitle(tab.title) || compactUrl || `Tab ${tab.id}`;
        return {
            id: tab.id,
            title,
            url: actualUrl || "No URL",
            actualUrl,
            hostname,
            domainKey,
            pathHint,
            compactUrl,
            line: `${tab.id} | ${title} | ${compactUrl}`,
        };
    });
}

function splitLargeClusterBalanced(cluster: PreparedAiTab[], maxBatchSize: number, maxBatchChars: number): PreparedAiTab[][] {
    // Sort by path hint then title so tabs from the same repo / section / show stay in the same batch.
    const sorted = [...cluster].sort((a, b) => {
        const pathCompare = a.pathHint.localeCompare(b.pathHint);
        if (pathCompare !== 0) return pathCompare;
        return a.title.localeCompare(b.title);
    });

    const chunkCount = Math.max(1, Math.ceil(sorted.length / maxBatchSize));
    const targetSize = Math.ceil(sorted.length / chunkCount);

    const chunks: PreparedAiTab[][] = [];
    let current: PreparedAiTab[] = [];
    let currentChars = 0;

    for (const tab of sorted) {
        const lineLen = tab.line.length + 1;
        const hitsCount = current.length >= targetSize || current.length >= maxBatchSize;
        const hitsChars = current.length > 0 && currentChars + lineLen > maxBatchChars;

        if (hitsCount || hitsChars) {
            chunks.push(current);
            current = [];
            currentChars = 0;
        }
        current.push(tab);
        currentChars += lineLen;
    }

    if (current.length > 0) {
        chunks.push(current);
    }

    return chunks;
}

/**
 * Programmatically clusters tabs by domain affinity and packs them into
 * token-safe batches for small on-device models (like Gemini Nano).
 *
 * Guarantees:
 * - Same-domain tabs stay together in a single batch whenever cluster size <= maxBatchSize.
 * - Oversized domains are sorted by path/title and split evenly so sub-topics stay adjacent.
 * - Every input tab appears in exactly one batch.
 * - Every batch respects maxBatchSize and maxBatchChars (unless a single tab line exceeds maxBatchChars).
 */
export function buildProgrammaticTabBatches(
    tabs: PreparedAiTab[],
    options: { maxBatchSize?: number; maxBatchChars?: number } = {}
): PreparedAiTab[][] {
    const maxBatchSize = Math.max(2, options.maxBatchSize ?? 12);
    const maxBatchChars = Math.max(400, options.maxBatchChars ?? 2200);

    if (tabs.length === 0) return [];

    // If all tabs easily fit in a single batch, keep them together (still sorted by domain affinity for better grouping).
    const totalChars = tabs.reduce((sum, t) => sum + t.line.length + 1, 0);
    if (tabs.length <= maxBatchSize && totalChars <= maxBatchChars) {
        const byDomain = new Map<string, PreparedAiTab[]>();
        for (const tab of tabs) {
            const list = byDomain.get(tab.domainKey) ?? [];
            list.push(tab);
            byDomain.set(tab.domainKey, list);
        }
        return [[...byDomain.values()].flat()];
    }

    const clustersMap = new Map<string, PreparedAiTab[]>();
    for (const tab of tabs) {
        const list = clustersMap.get(tab.domainKey) ?? [];
        list.push(tab);
        clustersMap.set(tab.domainKey, list);
    }

    // Break oversized domain clusters into coherent balanced chunks first.
    const units: PreparedAiTab[][] = [];
    for (const cluster of clustersMap.values()) {
        const clusterChars = cluster.reduce((sum, t) => sum + t.line.length + 1, 0);
        if (cluster.length > maxBatchSize || clusterChars > maxBatchChars) {
            units.push(...splitLargeClusterBalanced(cluster, maxBatchSize, maxBatchChars));
        } else {
            units.push(cluster);
        }
    }

    // Pack larger clusters first (First-Fit Decreasing) so related clusters fill batches tightly.
    units.sort((a, b) => b.length - a.length);

    const batches: { tabs: PreparedAiTab[]; chars: number }[] = [];
    for (const unit of units) {
        const unitChars = unit.reduce((sum, t) => sum + t.line.length + 1, 0);

        let placed = false;
        for (const batch of batches) {
            if (batch.tabs.length + unit.length <= maxBatchSize && batch.chars + unitChars <= maxBatchChars) {
                batch.tabs.push(...unit);
                batch.chars += unitChars;
                placed = true;
                break;
            }
        }

        if (!placed) {
            batches.push({ tabs: [...unit], chars: unitChars });
        }
    }

    return batches.map((b) => b.tabs);
}

export function formatGroupName(rawName: string): string {
    const cleaned = (rawName || "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/^["'`#\-*:\s]+|["'`:\s]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

    if (!cleaned) return "Other";
    if (OTHER_GROUP_ALIASES.has(cleaned.toLowerCase())) return "Other";

    if (cleaned.length <= 14) return cleaned;

    // Trim on a word boundary when possible to avoid ugly mid-word cuts.
    if (cleaned[14] === " ") {
        return cleaned.slice(0, 14).trim();
    }
    const sliced = cleaned.slice(0, 14);
    const lastSpace = sliced.lastIndexOf(" ");
    if (lastSpace >= 6) {
        return sliced.slice(0, lastSpace).trim();
    }
    return sliced.trim();
}

export function normalizeGroupNameKey(name: string): string {
    const formatted = formatGroupName(name);
    if (formatted === "Other") return "other";
    return formatted
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function findMatchingGroupKey(mergedByKey: Map<string, SuggestedTabGroup>, key: string): string {
    if (mergedByKey.has(key) || key === "other") return key;
    if (key.length >= 4 && !key.endsWith("ss") && !key.endsWith("us") && !key.endsWith("is")) {
        if (key.endsWith("s") && mergedByKey.has(key.slice(0, -1))) {
            return key.slice(0, -1);
        }
        if (!key.endsWith("s") && mergedByKey.has(`${key}s`)) {
            return `${key}s`;
        }
    }
    return key;
}

export function domainToDisplayName(domainKey: string): string {
    if (DOMAIN_DISPLAY_NAMES[domainKey]) {
        return DOMAIN_DISPLAY_NAMES[domainKey];
    }
    if (domainKey.startsWith("browser:")) {
        return "Browser";
    }
    if (domainKey === "local-file") {
        return "Local Files";
    }
    if (domainKey === "other") {
        return "Other";
    }

    const base = domainKey.split(".")[0] || domainKey;
    const titled = base
        .split(/[-_]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
    return formatGroupName(titled || "Other");
}

export function inferBrandColor(groupName: string, tabs: PreparedAiTab[], modelColor?: string): ColorEnum {
    const validModelColor = verifyAllowedGroupColor(modelColor, "blue");

    // Check dominant domain in the group.
    const domainCounts = new Map<string, number>();
    for (const tab of tabs) {
        domainCounts.set(tab.domainKey, (domainCounts.get(tab.domainKey) ?? 0) + 1);
    }
    let dominantDomain = "";
    let dominantCount = 0;
    for (const [domain, count] of domainCounts.entries()) {
        if (count > dominantCount) {
            dominantDomain = domain;
            dominantCount = count;
        }
    }

    if (formatGroupName(groupName) === "Other") {
        return "grey";
    }

    if (dominantDomain && dominantCount >= Math.ceil(tabs.length * 0.6) && BRAND_COLORS[dominantDomain]) {
        // Prefer exact brand color when model returned missing/invalid or generic grey/blue on a strong brand.
        if (!modelColor || !ALLOWED_COLOR_SET.has(modelColor.trim().toLowerCase()) || modelColor === "grey") {
            return BRAND_COLORS[dominantDomain];
        }
    }

    return validModelColor;
}

export function coerceTabId(rawId: unknown): number | null {
    if (typeof rawId === "number" && Number.isInteger(rawId)) return rawId;
    if (typeof rawId === "string" && /^\d+$/.test(rawId.trim())) {
        return Number.parseInt(rawId.trim(), 10);
    }
    return null;
}

export function parseAndValidateBatchGroups(
    rawGroups: unknown,
    allowedTabIds: Set<number>,
    alreadySeenTabIds: Set<number> = new Set()
): SuggestedTabGroup[] {
    if (!Array.isArray(rawGroups)) return [];

    const validGroups: SuggestedTabGroup[] = [];

    for (const item of rawGroups) {
        if (!item || typeof item !== "object") continue;
        const candidate = item as { name?: unknown; color?: unknown; tabIds?: unknown; tab_ids?: unknown; ids?: unknown };
        const rawIds = Array.isArray(candidate.tabIds)
            ? candidate.tabIds
            : Array.isArray(candidate.tab_ids)
              ? candidate.tab_ids
              : Array.isArray(candidate.ids)
                ? candidate.ids
                : null;
        if (typeof candidate.name !== "string" || !rawIds) continue;

        const tabIds: number[] = [];
        for (const rawId of rawIds) {
            const id = coerceTabId(rawId);
            if (id === null || !allowedTabIds.has(id) || alreadySeenTabIds.has(id)) continue;
            alreadySeenTabIds.add(id);
            tabIds.push(id);
        }

        if (tabIds.length === 0) continue;

        validGroups.push({
            name: formatGroupName(candidate.name),
            color: verifyAllowedGroupColor(typeof candidate.color === "string" ? candidate.color : undefined, "blue"),
            tabIds,
        });
    }

    return validGroups;
}

function splitOversizedGroup(group: SuggestedTabGroup, tabsById: Map<number, PreparedAiTab>, maxGroupSize: number): SuggestedTabGroup[] {
    if (group.name === "Other" || group.tabIds.length <= maxGroupSize) {
        return [group];
    }

    const tabs = group.tabIds.map((id) => tabsById.get(id)).filter((t): t is PreparedAiTab => Boolean(t));

    // Try splitting cleanly by pathHint (e.g. different GitHub repos or subreddits) when it produces sensible sub-groups.
    const bySubKey = new Map<string, PreparedAiTab[]>();
    for (const tab of tabs) {
        const key = tab.pathHint ? tab.pathHint.split("/")[0] : tab.domainKey;
        const list = bySubKey.get(key) ?? [];
        list.push(tab);
        bySubKey.set(key, list);
    }

    if (bySubKey.size >= 2 && bySubKey.size <= Math.ceil(tabs.length / 2)) {
        const subChunks: SuggestedTabGroup[] = [];
        const sortedEntries = [...bySubKey.entries()].sort((a, b) => b[1].length - a[1].length);
        const packed: PreparedAiTab[][] = [];

        for (const [, subTabs] of sortedEntries) {
            if (subTabs.length > maxGroupSize) {
                for (let i = 0; i < subTabs.length; i += maxGroupSize) {
                    packed.push(subTabs.slice(i, i + maxGroupSize));
                }
                continue;
            }
            const target = packed.find((p) => p.length + subTabs.length <= maxGroupSize);
            if (target) {
                target.push(...subTabs);
            } else {
                packed.push([...subTabs]);
            }
        }

        if (packed.length > 1) {
            packed.forEach((chunk, idx) => {
                const suffix = ` ${idx + 1}`;
                const base = group.name.slice(0, 14 - suffix.length).trim();
                subChunks.push({
                    name: `${base}${suffix}`,
                    color: group.color,
                    tabIds: chunk.map((t) => t.id),
                });
            });
            return subChunks;
        }
    }

    // Fallback: balanced numbered chunks within maxGroupSize.
    const chunkCount = Math.ceil(group.tabIds.length / maxGroupSize);
    const chunkSize = Math.ceil(group.tabIds.length / chunkCount);
    const chunks: SuggestedTabGroup[] = [];
    for (let i = 0; i < group.tabIds.length; i += chunkSize) {
        const idx = chunks.length + 1;
        const suffix = ` ${idx}`;
        const base = group.name.slice(0, 14 - suffix.length).trim();
        chunks.push({
            name: `${base}${suffix}`,
            color: group.color,
            tabIds: group.tabIds.slice(i, i + chunkSize),
        });
    }
    return chunks;
}

/**
 * Merges multi-batch Auto Group results, normalizes names/colors, recovers any
 * omitted tabs deterministically, splits oversized groups, and sorts alphabetically
 * with "Other" last.
 */
export function consolidateAutoOrganizeGroups(
    batchGroups: SuggestedTabGroup[],
    allPreparedTabs: PreparedAiTab[],
    options: { maxGroupSize?: number } = {}
): SuggestedTabGroup[] {
    const maxGroupSize = Math.max(4, options.maxGroupSize ?? 7);
    const tabsById = new Map(allPreparedTabs.map((t) => [t.id, t]));
    const allowedIds = new Set(tabsById.keys());
    const assignedIds = new Set<number>();

    const mergedByKey = new Map<string, SuggestedTabGroup>();

    for (const group of batchGroups) {
        const validIds: number[] = [];
        for (const rawId of group.tabIds) {
            const id = coerceTabId(rawId);
            if (id === null || !allowedIds.has(id) || assignedIds.has(id)) continue;
            assignedIds.add(id);
            validIds.push(id);
        }
        if (validIds.length === 0) continue;

        const formattedName = formatGroupName(group.name);
        const key = findMatchingGroupKey(mergedByKey, normalizeGroupNameKey(formattedName));
        const existing = mergedByKey.get(key);

        if (existing) {
            existing.tabIds.push(...validIds);
        } else {
            mergedByKey.set(key, {
                name: formattedName,
                color: verifyAllowedGroupColor(group.color, formattedName === "Other" ? "grey" : "blue"),
                tabIds: validIds,
            });
        }
    }

    // Recover any tabs the model omitted so 100% of tabs are organized.
    const missingTabs = allPreparedTabs.filter((t) => !assignedIds.has(t.id));
    if (missingTabs.length > 0) {
        const stillMissing: PreparedAiTab[] = [];

        // Pass 1: attach to an existing non-Other group sharing the same domainKey if under maxGroupSize.
        for (const tab of missingTabs) {
            let attached = false;
            if (tab.domainKey !== "other") {
                for (const group of mergedByKey.values()) {
                    if (group.name === "Other" || group.tabIds.length >= maxGroupSize) continue;
                    const sharesDomain = group.tabIds.some((id) => tabsById.get(id)?.domainKey === tab.domainKey);
                    if (sharesDomain) {
                        group.tabIds.push(tab.id);
                        assignedIds.add(tab.id);
                        attached = true;
                        break;
                    }
                }
            }
            if (!attached) {
                stillMissing.push(tab);
            }
        }

        // Pass 2: group >= 2 remaining missing tabs by same domain; put isolated leftovers in "Other".
        const missingByDomain = new Map<string, PreparedAiTab[]>();
        for (const tab of stillMissing) {
            const list = missingByDomain.get(tab.domainKey) ?? [];
            list.push(tab);
            missingByDomain.set(tab.domainKey, list);
        }

        const otherBucket: number[] = [];
        for (const [domainKey, domainTabs] of missingByDomain.entries()) {
            if (domainKey !== "other" && domainTabs.length >= 2) {
                const name = domainToDisplayName(domainKey);
                const key = normalizeGroupNameKey(name);
                const existing = mergedByKey.get(key);
                if (existing) {
                    existing.tabIds.push(...domainTabs.map((t) => t.id));
                } else {
                    mergedByKey.set(key, {
                        name,
                        color: inferBrandColor(name, domainTabs),
                        tabIds: domainTabs.map((t) => t.id),
                    });
                }
            } else {
                otherBucket.push(...domainTabs.map((t) => t.id));
            }
        }

        if (otherBucket.length > 0) {
            const existingOther = mergedByKey.get("other");
            if (existingOther) {
                existingOther.tabIds.push(...otherBucket);
            } else {
                mergedByKey.set("other", {
                    name: "Other",
                    color: "grey",
                    tabIds: otherBucket,
                });
            }
        }
    }

    // Refine brand colors and split oversized groups cleanly.
    const finalGroups: SuggestedTabGroup[] = [];
    for (const group of mergedByKey.values()) {
        const groupTabs = group.tabIds.map((id) => tabsById.get(id)).filter((t): t is PreparedAiTab => Boolean(t));
        const refinedGroup: SuggestedTabGroup = {
            ...group,
            color: inferBrandColor(group.name, groupTabs, group.color),
        };
        finalGroups.push(...splitOversizedGroup(refinedGroup, tabsById, maxGroupSize));
    }

    // Sort alphabetically with "Other" last.
    finalGroups.sort((a, b) => {
        if (a.name === "Other" && b.name !== "Other") return 1;
        if (b.name === "Other" && a.name !== "Other") return -1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });

    return finalGroups;
}

/**
 * Merges multi-batch Prompt to Organize results without adding unmatched tabs.
 */
export function consolidatePromptOrganizeGroups(
    batchGroups: SuggestedTabGroup[],
    allPreparedTabs: PreparedAiTab[]
): SuggestedTabGroup[] {
    const tabsById = new Map(allPreparedTabs.map((t) => [t.id, t]));
    const allowedIds = new Set(tabsById.keys());
    const assignedIds = new Set<number>();
    const mergedByKey = new Map<string, SuggestedTabGroup>();

    for (const group of batchGroups) {
        const validIds: number[] = [];
        for (const rawId of group.tabIds) {
            const id = coerceTabId(rawId);
            if (id === null || !allowedIds.has(id) || assignedIds.has(id)) continue;
            assignedIds.add(id);
            validIds.push(id);
        }
        if (validIds.length === 0) continue;

        const formattedName = formatGroupName(group.name);
        const key = findMatchingGroupKey(mergedByKey, normalizeGroupNameKey(formattedName));
        const existing = mergedByKey.get(key);

        if (existing) {
            existing.tabIds.push(...validIds);
        } else {
            const groupTabs = validIds.map((id) => tabsById.get(id)).filter((t): t is PreparedAiTab => Boolean(t));
            mergedByKey.set(key, {
                name: formattedName,
                color: inferBrandColor(formattedName, groupTabs, group.color),
                tabIds: validIds,
            });
        }
    }

    return [...mergedByKey.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

function canonicalizeUselessReason(rawReason: string): string {
    const cleaned = (rawReason || "").trim();
    if (!cleaned) return "Other";
    const lower = cleaned.toLowerCase();

    if (lower.includes("error") || lower.includes("404") || lower.includes("timeout") || lower.includes("failed")) {
        return "Error pages";
    }
    if (lower.includes("temp") || lower.includes("reset") || lower.includes("verif") || lower.includes("one-time")) {
        return "Temporary pages";
    }
    if (lower.includes("search")) {
        return "Old search results";
    }
    if (lower.includes("login") || lower.includes("sign in") || lower.includes("signin") || lower.includes("signup") || lower.includes("auth")) {
        return "Login pages";
    }
    if (OTHER_GROUP_ALIASES.has(lower) || lower.includes("blank") || lower.includes("new tab")) {
        return "Other";
    }
    return cleaned.slice(0, 32);
}

/**
 * Merges multi-batch Auto Clean (delete useless tabs) results by canonical reason
 * in Sharp Tabs' standard display order.
 */
export function consolidateUselessTabGroups(
    batchGroups: SuggestedUselessGroup[],
    availableTabIds: Set<number>
): SuggestedUselessGroup[] {
    const assignedIds = new Set<number>();
    const byReason = new Map<string, number[]>();

    for (const group of batchGroups) {
        if (!group || typeof group !== "object" || !Array.isArray(group.tabIds)) continue;
        const reason = canonicalizeUselessReason(typeof group.reason === "string" ? group.reason : "Other");

        const validIds: number[] = [];
        for (const rawId of group.tabIds) {
            const id = coerceTabId(rawId);
            if (id === null || !availableTabIds.has(id) || assignedIds.has(id)) continue;
            assignedIds.add(id);
            validIds.push(id);
        }

        if (validIds.length === 0) continue;
        const existing = byReason.get(reason) ?? [];
        existing.push(...validIds);
        byReason.set(reason, existing);
    }

    const reasonOrder = new Map<string, number>(CANONICAL_USELESS_REASONS.map((r, idx) => [r, idx]));
    return [...byReason.entries()]
        .map(([reason, tabIds]) => ({ reason, tabIds }))
        .sort((a, b) => {
            const orderA = reasonOrder.get(a.reason) ?? 99;
            const orderB = reasonOrder.get(b.reason) ?? 99;
            if (orderA !== orderB) return orderA - orderB;
            return a.reason.localeCompare(b.reason);
        });
}
