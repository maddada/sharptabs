import { Gem } from "lucide-react";
import { CustomTooltip } from "../simple/CustomTooltip";

export function PremiumFeature() {
    return (
        <CustomTooltip content="Requires Chrome's built-in AI, your own Gemini API key, or the optional AI plan">
            <Gem className="absolute right-0 top-[-2px] h-4 w-4 cursor-pointer text-cyan-500" />
        </CustomTooltip>
    );
}
