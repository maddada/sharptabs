import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/icons/LoadingSpinner";
import { useAuthStore } from "@/stores/authStore";
import { usePremiumStatus } from "@/stores/premiumStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTabManagerStore } from "@/stores/tabManagerStore";
import { TabGroup } from "@/types/TabGroup";
import { cn } from "@/utils/cn";
import { getChromeBuiltInAiAvailability, nameGroupWithChromeAi } from "@/utils/ai/chromeBuiltInAi";
import { getUnavailableAiMessage, resolveAiProvider } from "@/utils/ai/resolveAiProvider";
import { callGeminiDirect } from "@/utils/geminiDirectCall";
import { getConvexProxyUrl } from "@/utils/getConvexProxyUrl";
import { getGenerateGroupNamePrompt } from "@/utils/tabs/getGroupingPrompts";
import { Check, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

async function generateNewAiName(
    e: React.MouseEvent,
    group: TabGroup,
    isPremium: boolean,
    userEmail: string | null | undefined,
    geminiApiKey: string | undefined,
    useChromeBuiltInAi: boolean,
    setNewGroupName: (name: string) => void,
    setDisableGenerateNewAiName: (disable: boolean) => void,
    setIsGenerating: (generating: boolean) => void
) {
    e.preventDefault();
    const provider = await resolveAiProvider({
        isPremium,
        userEmail,
        geminiApiKey,
        useChromeBuiltInAi,
    });

    if (provider.kind === "none") {
        toast.error(getUnavailableAiMessage("AI group naming", provider));
        return;
    }

    setDisableGenerateNewAiName(true);
    setIsGenerating(true);

    try {
        let responseText: string;

        if (provider.kind === "chrome") {
            responseText = await nameGroupWithChromeAi(group.tabs);
        } else if (provider.kind === "byok") {
            const prompt = getGenerateGroupNamePrompt(group.tabs);
            console.log(prompt);
            responseText = await callGeminiDirect(provider.apiKey, prompt, "nameGroup");
        } else {
            const prompt = getGenerateGroupNamePrompt(group.tabs);
            console.log(prompt);
            const convexUrl = getConvexProxyUrl();

            if (!convexUrl) {
                toast.error("Configuration error: Convex URL not available");
                setIsGenerating(false);
                return;
            }

            const response = await fetch(`${convexUrl}/gemini-proxy`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: provider.email,
                    prompt: prompt,
                }),
            });

            if (!response.ok) {
                toast.error("Failed to generate group name");
                setIsGenerating(false);
                return;
            }

            const result = await response.json();
            responseText = result.candidates?.[0]?.content?.parts?.[0]?.text || "";

            if (!responseText) {
                toast.error("AI did not return a valid response");
                setIsGenerating(false);
                return;
            }
        }

        console.log(responseText);
        const [groupName, color] = responseText.split("|");
        console.log(color);
        if (groupName?.trim()) {
            setNewGroupName(groupName.trim());
        }
        setIsGenerating(false);
    } catch (error) {
        console.log("Error generating group name:", error);
        toast.error("Failed to generate group name");
        setIsGenerating(false);
    }
    // Note: Button remains disabled after generation (success or failure)
}

export function RenameGroupDialog() {
    const isRenameModalOpen = useTabManagerStore((state) => state.isRenameModalOpen);
    const setIsRenameModalOpen = useTabManagerStore((state) => state.actions.setIsRenameModalOpen);
    const group = useTabManagerStore((state) => state.activeTabGroup);

    const [newGroupName, setNewGroupName] = useState(group?.title || "");
    const [disableGenerateNewAiName, setDisableGenerateNewAiName] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const { isPremium } = usePremiumStatus();
    const user = useAuthStore((state) => state.user);
    const aiAutoGroupNaming = useSettingsStore((state) => state.settings.aiAutoGroupNaming);
    const geminiApiKey = useSettingsStore((state) => state.settings.geminiApiKey);
    const useChromeBuiltInAi = useSettingsStore((state) => state.settings.useChromeBuiltInAi);
    const [chromeAiReady, setChromeAiReady] = useState(false);
    const hasOwnApiKey = Boolean(geminiApiKey?.trim());
    const canUseAI = (isPremium || hasOwnApiKey || (useChromeBuiltInAi && chromeAiReady)) && aiAutoGroupNaming;

    useEffect(() => {
        if (isRenameModalOpen === true) {
            // Reset the disabled state only when opening a new rename session
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setDisableGenerateNewAiName(false);
            setIsGenerating(false);
            setNewGroupName(group?.title || "");

            if (aiAutoGroupNaming && !isPremium && !hasOwnApiKey && useChromeBuiltInAi) {
                let cancelled = false;
                getChromeBuiltInAiAvailability().then((status) => {
                    if (!cancelled) {
                        setChromeAiReady(status === "available");
                    }
                });
                return () => {
                    cancelled = true;
                };
            }
            setChromeAiReady(false);
        }
    }, [isRenameModalOpen, group?.title, aiAutoGroupNaming, isPremium, hasOwnApiKey, useChromeBuiltInAi]);

    async function handleRename() {
        try {
            if (!group) return;
            await chrome.tabGroups.update(group.id, { title: newGroupName });
            setIsRenameModalOpen(false);
        } catch (error) {
            console.log("Error renaming group:", error);
        }
    }

    return (
        <Dialog
            modal={true}
            open={isRenameModalOpen}
            aria-describedby={undefined}
            onOpenChange={(newOpen) => {
                if (!newOpen) {
                    return;
                }
            }}
        >
            <DialogContent
                id="rename-group-dialog"
                hideCloseButton
                aria-describedby={undefined}
                className="max-w-[calc(100vw-2rem)] rounded-lg px-4 sm:w-[400px] sm:max-w-[calc(100vw-2rem)] sm:px-6"
                onInteractOutside={(e) => {
                    e.preventDefault();
                }}
                onKeyDown={(e) => {
                    if (e.key === "Escape") {
                        setIsRenameModalOpen(false);
                    }
                }}
            >
                <DialogHeader>
                    <DialogTitle>Rename</DialogTitle>
                </DialogHeader>
                <div className="relative">
                    <Input
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="Enter group name"
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                handleRename();
                            }

                            if (e.key === "Escape") {
                                setNewGroupName(group?.title || "");
                                setIsRenameModalOpen(false);
                            }
                        }}
                        autoFocus
                    />
                    {canUseAI && (
                        <Button
                            type="button"
                            variant="link"
                            onClick={(e) => {
                                if (!group || isGenerating || disableGenerateNewAiName) return;
                                generateNewAiName(
                                    e,
                                    group,
                                    isPremium,
                                    user?.email,
                                    geminiApiKey,
                                    useChromeBuiltInAi,
                                    setNewGroupName,
                                    setDisableGenerateNewAiName,
                                    setIsGenerating
                                );
                            }}
                            className={cn(
                                "absolute right-[-7px] top-[-40px] h-fit transform rounded-full px-1.5 py-1.5 text-foreground focus:outline-none [&_svg]:size-4",
                                (disableGenerateNewAiName || isGenerating) && "opacity-80 cursor-default"
                            )}
                            title={(() => {
                                if (isGenerating) {
                                    return "Generating group name...";
                                }

                                if (disableGenerateNewAiName) {
                                    return "Finished generating group name";
                                }

                                return "Generate group name";
                            })()}
                            tabIndex={-1}
                        >
                            {isGenerating ? <LoadingSpinner /> : disableGenerateNewAiName ? <Check /> : <Sparkles />}
                        </Button>
                    )}
                </div>
                <DialogFooter className="gap-1.5">
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setIsRenameModalOpen(false);
                            handleRename();
                        }}
                    >
                        Save
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => {
                            setIsRenameModalOpen(false);
                        }}
                    >
                        Cancel
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
