import { Plan } from "@/types";
import { Features } from "@/types/features/_types";

export const FEATURE_CONFIG: Record<Plan, Features> = {
    free: {
        tokenLimit: 100,
        prioritySupport: false,
        dedicatedAccountManager: false,
    },
    pro: {
        tokenLimit: 1000, // Equivalent to 1 million tokens, assuming an average of 1000 tokens per message
        prioritySupport: true,
        dedicatedAccountManager: false,
    },
    enterprise: {
        tokenLimit: Infinity,
        prioritySupport: true,
        dedicatedAccountManager: true,
    },
};