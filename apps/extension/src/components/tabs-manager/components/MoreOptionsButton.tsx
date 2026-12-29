import { ConfirmUngroupAllDialog } from "@/components/dialogs/ConfirmUngroupAllDialog";
import { PromptToOrganizeDialog } from "@/components/dialogs/PromptToOrganizeDialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuthStore } from "@/stores/authStore";
import { usePremiumStatus } from "@/stores/premiumStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTabsStore } from "@/stores/tabsStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { cn } from "@/utils/cn";
import { discardTabsNativelySafely } from "@/utils/tabs/discardTabsNativelySafely";
import { filterSuspendableTabs } from "@/utils/tabs/filterSuspendableTabs";
import { findWorkspaceContainingTabById, isTabInWorkspace } from "@/utils/workspaces/workspaceFilter";
import { Separator } from "@radix-ui/react-separator";
import {
    BrushCleaning,
    ChevronsDownUp,
    ChevronsUpDown,
    Ellipsis,
    FolderOpen,
    History,
    Link2,
    Loader2,
    MapPin,
    MessageSquareText,
    Moon,
    PanelsTopLeft,
    RefreshCcw,
    Save,
    SettingsIcon,
    Sparkles,
    Undo2,
} from "lucide-react";
import { ReactNode, RefObject, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { handleAutoOrganize } from "../helpers/handleAutoOrganize";
import { handleDeleteUselessTabs } from "../helpers/handleDeleteUselessTabs";
import { handleUngroupAllTabs } from "../helpers/handleUngroupAllTabs";
import { mergeAllWindows } from "../helpers/mergeAllWindows";

import { getOpacityClass } from "@/utils/getOpacityClass";
import { getUnavailableAiMessage, resolveAiProvider } from "@/utils/ai/resolveAiProvider";
import { expandAndScrollToActiveTab } from "@/utils/tabs/expandAndScrollToActiveTab";
import { handleSaveSession as handleSaveSessionUtil } from "../../sessions/sessionHandlers";
import { useTabManagerStore } from "@/stores/tabManagerStore";

function MoreOptionsMenuContent({
    children,
    inPopup,
    isOpen,
    popupMenuRef,
}: {
    children: ReactNode;
    inPopup: boolean;
    isOpen: boolean;
    popupMenuRef: RefObject<HTMLDivElement | null>;
}) {
    if (inPopup) {
        if (!isOpen) return null;

        return createPortal(
            <div
                ref={popupMenuRef}
                id="options-menu-popover"
                role="dialog"
                aria-label="More options"
                className="fixed right-2 top-8 z-50 w-fit rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
            >
                {children}
            </div>,
            document.body
        );
    }

    return (
        <PopoverContent id="options-menu-popover" className="mr-4 w-fit p-1">
            {children}
        </PopoverContent>
    );
}

export function MoreOptionsButton() {
    // Get values from stores
    const isAutoOrganizeLoading = useTabManagerStore((state) => state.isAutoOrganizeLoading);
    const isDeleteUselessTabsLoading = useTabManagerStore((state) => state.isDeleteUselessTabsLoading);
    const inPopup = useTabManagerStore((state) => state.inPopup);
    const { setIsRestoreDialogOpen, setIsBulkOpenLinksDialogOpen } = useTabManagerStore((state) => state.actions);
    const [isUngroupDialogOpen, setIsUngroupDialogOpen] = useState(false);
    const [isUngrouping, setIsUngrouping] = useState(false);
    const [isMergingWindows, setIsMergingWindows] = useState(false);
    const [isPopoverOpen, setIsPopoverOpen] = useState(false);
    const [isPromptToOrganizeDialogOpen, setIsPromptToOrganizeDialogOpen] = useState(false);
    const popupMenuRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const settings = useSettingsStore((state) => state.settings);
    const opacityClass = getOpacityClass(settings.headerFooterOpacity);

    const { isPremium } = usePremiumStatus();
    const user = useAuthStore((state) => state.user);
    const geminiApiKey = settings.geminiApiKey;
    const normalizedGeminiApiKey = geminiApiKey?.trim();
    const hasOwnApiKey = Boolean(normalizedGeminiApiKey);

    // Workspace logic for scroll to current tab and workspace-scoped suspend
    const { workspaces, activeWorkspaceId, actions: workspaceActions } = useWorkspaceStore();
    const activeTabId = useTabsStore((s) => s.activeTabId);
    const tabGroups = useTabsStore((s) => s.tabGroups);
    const collapsedGroups = useTabsStore((s) => s.collapsedGroups);
    const { setCollapsedGroups } = useTabsStore((s) => s.actions);
    const { setSkipAnimation } = useTabManagerStore((s) => s.actions);

    const activeTabGroupId = tabGroups.find((group) => group.tabs.some((tab) => tab.id === activeTabId))?.id;
    const collapsibleGroupIds = tabGroups.map((group) => group.id).filter((id) => id !== activeTabGroupId);
    const areAllGroupsCollapsed = collapsibleGroupIds.length > 0 && collapsibleGroupIds.every((id) => collapsedGroups.has(id));

    useEffect(() => {
        if (!inPopup || !isPopoverOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!triggerRef.current?.contains(target) && !popupMenuRef.current?.contains(target)) {
                setIsPopoverOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setIsPopoverOpen(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [inPopup, isPopoverOpen]);

    const handleScrollToCurrentTab = async () => {
        setIsPopoverOpen(false);

        // If workspaces are enabled, find and switch to the workspace containing the active tab
        if (settings.enableWorkspaces) {
            try {
                // Get active tab
                const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
                if (activeTab?.id) {
                    // Get current window ID
                    const currentWindow = await chrome.windows.getCurrent();
                    if (currentWindow.id) {
                        // Load workspace assignments
                        const result = await chrome.storage.local.get("workspaceAssignments");
                        const workspaceAssignments = result.workspaceAssignments?.[currentWindow.id] || {};

                        // Find which workspace contains this tab
                        const workspace = await findWorkspaceContainingTabById(activeTab.id, workspaceAssignments, workspaces);

                        // Switch to that workspace if found
                        if (workspace) {
                            workspaceActions.setActiveWorkspaceId(workspace.id);
                            // Small delay to allow UI to update before scrolling
                            setTimeout(() => {
                                expandAndScrollToActiveTab(true, activeTab.id);
                            }, 100);
                            return;
                        }
                    }
                }
            } catch (error) {
                console.error("Error switching workspace:", error);
            }
        }

        // Fallback to just scrolling
        expandAndScrollToActiveTab(true);
    };

    const onConfirmUngroup = async () => {
        setIsUngrouping(true);
        setIsPopoverOpen(false);
        await handleUngroupAllTabs();
        setIsUngrouping(false);
        setIsUngroupDialogOpen(false);
    };

    const handleSaveSessionClick = () => {
        setIsPopoverOpen(false);
        handleSaveSessionUtil();
    };

    const handleDiscardAllTabsInWindow = async () => {
        setIsPopoverOpen(false);
        try {
            console.log("[Suspend] handleDiscardAllTabsInWindow called");

            const tabs = await chrome.tabs.query({ currentWindow: true });
            let candidateTabs = tabs;

            // When workspaces are enabled, only suspend tabs in the active workspace
            if (settings.enableWorkspaces && activeWorkspaceId) {
                const currentWindow = await chrome.windows.getCurrent();
                const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
                if (currentWindow.id && activeWorkspace) {
                    const storage = await chrome.storage.local.get("workspaceAssignments");
                    const windowAssignments = storage.workspaceAssignments?.[currentWindow.id] || {};
                    const customWorkspaces = workspaces.filter((w) => !w.isDefault);

                    candidateTabs = tabs.filter((tab) => {
                        if (tab.pinned && settings.sharePinnedTabsBetweenWorkspaces) return true;
                        const asTab = { id: tab.id ?? -1, url: tab.url || "" } as any;
                        if (activeWorkspace.isDefault) {
                            return !customWorkspaces.some((w) => isTabInWorkspace(asTab, w.id, windowAssignments));
                        }
                        return isTabInWorkspace(asTab, activeWorkspace.id, windowAssignments);
                    });
                }
            }

            const tabsToSuspend = filterSuspendableTabs(candidateTabs, {
                autoSuspendPinnedTabs: settings.autoSuspendPinnedTabs,
                enableSuspendingGroupedTabs: settings.enableSuspendingGroupedTabs,
                autoSuspendExcludedDomains: settings.autoSuspendExcludedDomains,
            });

            console.log(`[Suspend] Found ${tabsToSuspend.length} tab(s) to suspend`);

            if (tabsToSuspend.length === 0) {
                toast.info("No eligible tabs to suspend.", { position: "top-center" });
                return;
            }

            const tabIdsToDiscard = tabsToSuspend.map((t) => t.id).filter((id): id is number => typeof id === "number");
            const windowId = tabs[0]?.windowId;
            await discardTabsNativelySafely(tabIdsToDiscard, { windowId });
            toast.success(`Suspended ${tabIdsToDiscard.length} tab${tabIdsToDiscard.length === 1 ? "" : "s"}.`, {
                position: "top-center",
            });
        } catch (error) {
            console.log("Error discarding tabs:", error);
            toast.error("Could not suspend tabs.", { position: "top-center" });
        }
    };

    const handleToggleCollapseExpandAll = () => {
        setIsPopoverOpen(false);
        if (collapsibleGroupIds.length === 0) return;
        setSkipAnimation(true);
        if (areAllGroupsCollapsed) {
            setCollapsedGroups(new Set());
        } else {
            setCollapsedGroups(new Set(collapsibleGroupIds));
        }
    };

    const openAiSettings = () => {
        chrome.tabs.create({ url: chrome.runtime.getURL("settings.html#ai-features") });
    };

    const handleRestoreSessionClick = () => {
        setIsPopoverOpen(false);
        setIsRestoreDialogOpen(true);
    };

    const handleMergeAllWindows = async () => {
        setIsPopoverOpen(false);
        setIsMergingWindows(true);

        try {
            const mergedTabCount = await mergeAllWindows();
            if (mergedTabCount === 0) {
                toast.info("All tabs are already in this window.");
            } else {
                toast.success(`Merged ${mergedTabCount} tab${mergedTabCount === 1 ? "" : "s"} into this window.`);
            }
        } catch (error) {
            console.error("Error merging browser windows:", error);
            toast.error("Could not merge all browser windows.");
        } finally {
            setIsMergingWindows(false);
        }
    };

    const handleAutoOrganizeClick = async () => {
        setIsPopoverOpen(false);
        const provider = await resolveAiProvider({
            isPremium,
            userEmail: user?.email,
            geminiApiKey: normalizedGeminiApiKey,
            useChromeBuiltInAi: settings.useChromeBuiltInAi,
        });
        if (provider.kind === "none") {
            toast.error(getUnavailableAiMessage("AI Auto Group", provider), {
                position: "top-center",
                action: { label: "Open Settings", onClick: openAiSettings },
            });
            return;
        }
        handleAutoOrganize(isPremium, user?.email, normalizedGeminiApiKey);
    };

    const handlePromptToOrganizeClick = async () => {
        setIsPopoverOpen(false);
        const provider = await resolveAiProvider({
            isPremium,
            userEmail: user?.email,
            geminiApiKey: normalizedGeminiApiKey,
            useChromeBuiltInAi: settings.useChromeBuiltInAi,
        });
        if (provider.kind === "none") {
            toast.error(getUnavailableAiMessage("Prompt to organize", provider), {
                position: "top-center",
                action: { label: "Open Settings", onClick: openAiSettings },
            });
            return;
        }
        setIsPromptToOrganizeDialogOpen(true);
    };

    const handlePromptToOrganizeSubmit = (prompt: string) => {
        handleAutoOrganize(isPremium, user?.email, normalizedGeminiApiKey, prompt);
    };

    const handleDeleteUselessTabsClick = async () => {
        setIsPopoverOpen(false);
        const provider = await resolveAiProvider({
            isPremium,
            userEmail: user?.email,
            geminiApiKey: normalizedGeminiApiKey,
            useChromeBuiltInAi: settings.useChromeBuiltInAi,
        });
        if (provider.kind === "none") {
            toast.error(getUnavailableAiMessage("AI Auto Clean", provider), {
                position: "top-center",
                action: { label: "Open Settings", onClick: openAiSettings },
            });
            return;
        }
        handleDeleteUselessTabs(isPremium, user?.email, normalizedGeminiApiKey);
    };

    return (
        <>
            <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                <PopoverTrigger asChild>
                    <Button
                        ref={triggerRef}
                        id="header-options-menu"
                        aria-label="More options"
                        variant="ghost"
                        className={cn("header-menu-trigger menu-button h-6 px-2", opacityClass)}
                        tabIndex={-1}
                    >
                        <Ellipsis className="h-4 w-4" />
                    </Button>
                </PopoverTrigger>
                <MoreOptionsMenuContent inPopup={inPopup} isOpen={isPopoverOpen} popupMenuRef={popupMenuRef}>
                    <div className="flex flex-col space-y-1">
                        {/* Only show reload extension button in development mode */}
                        {process.env.NODE_ENV === "development" && (
                            <Button
                                variant="ghost"
                                className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    window.location.reload();
                                }}
                            >
                                <RefreshCcw className="mr-2 h-4 w-4" />
                                Reload Extension
                            </Button>
                        )}

                        {settings.headerDropdownMenu.map((item) => {
                            if (!item.visible) return null;

                            if (item.type === "separator") {
                                return <Separator key={item.id} className="my-2 border-b-[1px] border-gray-300 dark:border-gray-800" />;
                            }

                            // Render menu items based on their ID
                            switch (item.id) {
                                case "scrollToCurrentTab":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={handleScrollToCurrentTab}
                                        >
                                            <MapPin className="mr-2 h-4 w-4" />
                                            Go to Active Tab
                                        </Button>
                                    );

                                case "restoreClosed":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={async () => {
                                                await chrome.sessions.restore();
                                                setIsPopoverOpen(false);
                                            }}
                                        >
                                            <Undo2 className="mr-2 h-4 w-4" />
                                            Restore Closed
                                        </Button>
                                    );

                                case "saveSession":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={handleSaveSessionClick}
                                        >
                                            <Save className="mr-2 h-4 w-4" />
                                            Save Session
                                        </Button>
                                    );

                                case "restoreSession":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={handleRestoreSessionClick}
                                        >
                                            <History className="mr-2 h-4 w-4" />
                                            Restore Session
                                        </Button>
                                    );

                                case "aiAutoGroup":
                                    if (!settings.aiAutoOrganizeTabs) return null;
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            disabled={isAutoOrganizeLoading}
                                            onClick={handleAutoOrganizeClick}
                                        >
                                            {isAutoOrganizeLoading ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            ) : (
                                                <Sparkles className="mr-2 h-4 w-4" />
                                            )}
                                            AI Auto Group
                                        </Button>
                                    );

                                case "aiPromptToOrganize":
                                    if (!settings.aiPromptToOrganize) return null;
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            disabled={isAutoOrganizeLoading}
                                            onClick={handlePromptToOrganizeClick}
                                        >
                                            {isAutoOrganizeLoading ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            ) : (
                                                <MessageSquareText className="mr-2 h-4 w-4" />
                                            )}
                                            Prompt to organize
                                        </Button>
                                    );

                                case "aiAutoClean":
                                    if (!settings.aiAutoCleaner) return null;
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            disabled={isDeleteUselessTabsLoading}
                                            onClick={handleDeleteUselessTabsClick}
                                        >
                                            {isDeleteUselessTabsLoading ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            ) : (
                                                <BrushCleaning className="mr-2 h-4 w-4" />
                                            )}
                                            AI Auto Clean
                                        </Button>
                                    );

                                case "collapseExpandAll":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            disabled={collapsibleGroupIds.length === 0}
                                            onClick={handleToggleCollapseExpandAll}
                                        >
                                            {areAllGroupsCollapsed ? (
                                                <ChevronsUpDown className="mr-2 h-4 w-4" />
                                            ) : (
                                                <ChevronsDownUp className="mr-2 h-4 w-4" />
                                            )}
                                            {areAllGroupsCollapsed ? "Expand All" : "Collapse All"}
                                        </Button>
                                    );

                                case "ungroupAll":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={() => {
                                                setIsUngroupDialogOpen(true);
                                                setIsPopoverOpen(false);
                                            }}
                                        >
                                            <FolderOpen className="mr-2 h-4 w-4" />
                                            Ungroup All
                                        </Button>
                                    );

                                case "suspendAll":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={handleDiscardAllTabsInWindow}
                                        >
                                            <Moon className="mr-2 h-4 w-4" />
                                            Suspend All
                                        </Button>
                                    );

                                case "bulkOpenLinks":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={() => {
                                                setIsPopoverOpen(false);
                                                setIsBulkOpenLinksDialogOpen(true);
                                            }}
                                        >
                                            <Link2 className="mr-2 h-4 w-4" />
                                            Bulk Open Links
                                        </Button>
                                    );

                                case "mergeAllWindows":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            disabled={isMergingWindows}
                                            onClick={handleMergeAllWindows}
                                        >
                                            {isMergingWindows ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            ) : (
                                                <PanelsTopLeft className="mr-2 h-4 w-4" />
                                            )}
                                            Merge All Windows
                                        </Button>
                                    );

                                case "settings":
                                    return (
                                        <Button
                                            key={item.id}
                                            variant="ghost"
                                            className="h-8 w-full justify-start px-2 text-base font-normal hover:bg-gray-300 dark:hover:bg-gray-600"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsPopoverOpen(false);
                                                chrome.runtime.openOptionsPage();
                                            }}
                                        >
                                            <SettingsIcon className="mr-2 h-4 w-4" />
                                            Settings
                                        </Button>
                                    );

                                default:
                                    return null;
                            }
                        })}
                    </div>
                </MoreOptionsMenuContent>
            </Popover>

            <ConfirmUngroupAllDialog
                isUngroupDialogOpen={isUngroupDialogOpen}
                setIsUngroupDialogOpen={setIsUngroupDialogOpen}
                onConfirmUngroup={onConfirmUngroup}
                isUngrouping={isUngrouping}
                setIsPopoverOpen={setIsPopoverOpen}
            />

            <PromptToOrganizeDialog
                open={isPromptToOrganizeDialogOpen}
                onOpenChange={setIsPromptToOrganizeDialogOpen}
                onSubmit={handlePromptToOrganizeSubmit}
            />
        </>
    );
}
