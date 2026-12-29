import { SavedSession } from "@/types/SavedSession";
import { Tab } from "@/types/Tab";
import { TabGroup } from "@/types/TabGroup";
import { useSettingsStore } from "@/stores/settingsStore";
import { toast } from "sonner";

const sessionToastOptions = {
    position: "top-center",
    closeButton: false,
} as const;

export const handleSaveSession = async () => {
    try {
        // Send message to service worker to save all windows
        const response = await chrome.runtime.sendMessage({ type: "SAVE_ALL_SESSIONS" });

        // Check if response is undefined (service worker not responding)
        if (!response) {
            throw new Error("No response from service worker. The service worker may not be running.");
        }

        if (response.success) {
            console.log("Save operation initiated successfully");
            toast.info("Saving sessions...", sessionToastOptions);

            // Wait a moment for the background save to complete, then refresh
            setTimeout(async () => {
                toast.success("All windows saved successfully!\n (Identical windows are ignored)", sessionToastOptions);
            }, 1000);
        } else {
            throw new Error(response.error || "Unknown error occurred");
        }
    } catch (error) {
        console.log("Error saving windows:", error);
        toast.error("Error saving windows. \n" + error, sessionToastOptions);
    }
};

export const handleDeleteSession = async (timestampToDelete: number, setSavedSessions: (sessions: SavedSession[]) => void) => {
    try {
        const result = await chrome.storage.local.get({ savedSessions: [] });
        const updatedSessions = (result.savedSessions as SavedSession[]).filter((session) => session.timestamp !== timestampToDelete);
        await chrome.storage.local.set({ savedSessions: updatedSessions });
        setSavedSessions(updatedSessions); // Update local state
        console.log("Session deleted successfully:", timestampToDelete);
    } catch (error) {
        console.log("Error deleting session:", error);
    }
};

// Restore a saved session in the background service worker so it completes even if the popup closes
export const handleRestoreSession = async (sessionToRestore: SavedSession, setIsRestoreDialogOpen: (isOpen: boolean) => void) => {
    setIsRestoreDialogOpen(false);

    const { settings } = useSettingsStore.getState();

    try {
        const response = await chrome.runtime.sendMessage({
            type: "RESTORE_SESSION",
            session: sessionToRestore,
            slowerRestoration: settings.slowerRestoration,
        });

        if (!response?.success) {
            throw new Error(response?.error || "Service worker did not respond.");
        }

        toast.info("Restoring session in a new window...", sessionToastOptions);
    } catch (error) {
        console.log("Error starting session restore:", error);
        toast.error(`Failed to restore session: ${error instanceof Error ? error.message : String(error)}`, sessionToastOptions);
    }
};

// Restore a single tab to the current window
export const handleRestoreSingleTab = async (tabToRestore: Tab) => {
    console.log("Attempting to restore single tab:", tabToRestore);

    try {
        const createdTab = await chrome.tabs.create({
            windowId: chrome.windows.WINDOW_ID_CURRENT, // Restore to current window
            url: tabToRestore.url,
            active: false, // Don't activate immediately
        });
        console.log("Single tab restored successfully:", createdTab.id);
        toast.success(`Tab "${tabToRestore.title || tabToRestore.url}" restored.`, sessionToastOptions);
    } catch (error) {
        console.log(`Error restoring single tab: ${tabToRestore.url}`, error);
        toast.error(`Failed to restore tab: ${error instanceof Error ? error.message : String(error)}`, sessionToastOptions);
    }
};

// Restore a single tab group in the background service worker so it works from both popup and sidepanel
export const handleRestoreSingleGroup = async (group: TabGroup) => {
    console.log("Attempting to restore single group:", group);

    if (!group.tabs || group.tabs.length === 0) {
        toast.info("Cannot restore an empty group.", sessionToastOptions);
        return;
    }

    const { settings } = useSettingsStore.getState();

    try {
        const currentWindow = await chrome.windows.getCurrent();
        if (!currentWindow.id) {
            throw new Error("Could not determine the current window.");
        }

        const response = await chrome.runtime.sendMessage({
            type: "RESTORE_SINGLE_GROUP",
            group,
            windowId: currentWindow.id,
            slowerRestoration: settings.slowerRestoration,
        });

        if (!response?.success) {
            throw new Error(response?.error || "Service worker did not respond.");
        }

        toast.success(`Restoring group "${group.title || "Untitled Group"}"...`, sessionToastOptions);
    } catch (error) {
        console.log("Error during single group restoration:", error);
        toast.error(`Failed to restore group: ${error instanceof Error ? error.message : String(error)}`, sessionToastOptions);
    }
};
