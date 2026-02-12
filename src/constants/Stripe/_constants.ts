import { Plan } from "@/types";

// USD currency
export const PLAN_PRICES: Record<Plan, number> = {
    free: 0,
    pro: 29,
    enterprise: 99,
};
export const PLAN_PRICE_IDS: Record<Plan, string> = {
    free: "price",
    pro: "price_1Szn53LO59EL2N5vcRNImO5s",
    enterprise: "price_1SznjoLO59EL2N5vyU6mMGtU",
};