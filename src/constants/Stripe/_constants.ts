import { Plan } from "@/types";
import { Features } from "@/types/features/_types";

// USD currency
export const PLAN_PRICES: Record<Plan, number> = {
    free: 0,
    pro: 29,
    enterprise: 99,
};
export const PLAN_PRICE_IDS: Record<string, string> = {
    //free: process.env.STRIPE_PRICE_ID_PRO ?? "",
    pro: process.env.STRIPE_PRICE_ID_PRO ?? "",//"price_1Szn53LO59EL2N5vcRNImO5s",
    enterprise: process.env.STRIPE_PRICE_ID_ENTERPRISE ?? "",//"price_1SznjoLO59EL2N5vyU6mMGtU",
};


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