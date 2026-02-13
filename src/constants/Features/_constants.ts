import { Plan } from "@/types";
import { Features } from "@/types/features/_types";

export const FEATURE_CONFIG: Record<Plan, Features> = {
    free: {
        tokenLimit: 500 * 1000, // Equivalent to 500k tokens, assuming an average of 1000 tokens per message
        prioritySupport: false,
        dedicatedAccountManager: false,
    },
    pro: {
        tokenLimit: 1500 * 1000, // Equivalent to 1.5 million tokens, assuming an average of 1000 tokens per message
        prioritySupport: true,
        dedicatedAccountManager: false,
    },
    enterprise: {
        tokenLimit: 2500 * 1000, // Equivalent to 25 million tokens, assuming an average of 1000 tokens per message
        prioritySupport: true,
        dedicatedAccountManager: true,
    },
};