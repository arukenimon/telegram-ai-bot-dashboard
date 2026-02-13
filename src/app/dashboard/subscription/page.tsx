"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Check, Loader2 } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase-browser";
import { UserAuth } from "@/components/contexts/AuthContextProvider";
import { Plan, PlanDetails } from "@/types";
import { UserClientController } from "@/controllers/User/_clientController";
import { PLAN_PRICE_IDS } from "@/constants/Stripe/_constants";
import { StripeClientController } from "@/controllers/Stripe/_clientController";




const plans: PlanDetails[] = [
    {
        id: "free",
        name: "Free",
        price: "$0",
        period: "forever",
        description: "Perfect for trying out OpenClaw",
        maxBots: 1,
        features: [
            { name: "1 bot", included: true },
            { name: "Basic analytics", included: true },
            { name: "Community support", included: true },
            { name: "Private/Public access mode", included: true },
            // { name: "Private access mode", included: false },
            { name: "Priority support", included: false },
        ],
    },
    {
        id: "pro",
        name: "Pro",
        price: "$29",
        period: "per month",
        description: "For professionals and growing teams",
        maxBots: 10,
        highlighted: true,
        features: [
            { name: "Up to 10 bots", included: true },
            { name: "Advanced analytics", included: true },
            { name: "Private/Public access mode", included: true },
            { name: "Email support", included: true },
            { name: "Custom bot configurations", included: true },
            { name: "Priority support", included: false },
        ],
    },
    {
        id: "enterprise",
        name: "Enterprise",
        price: "$99",
        period: "per month",
        description: "For large teams and organizations",
        maxBots: 50,
        features: [
            { name: "Up to 50 bots", included: true },
            { name: "Advanced analytics", included: true },
            { name: "Private/Public access mode", included: true },
            { name: "Priority support", included: true },
            { name: "Custom integrations", included: true },
            { name: "Dedicated account manager", included: true }, // This is a premium feature that provides enterprise customers with a dedicated point of contact for personalized support, strategic guidance, and assistance with onboarding, ensuring they get the most out of their OpenClaw experience.
        ],
    },
];

export default function SubscriptionPage() {
    const [selectedPlan, setSelectedPlan] = useState<PlanDetails | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const _user = new UserClientController();
    const _stripe = new StripeClientController();
    const supabase = createClient();

    const { user } = UserAuth();

    const { data: subscription, isLoading, isFetching, refetch } = useQuery({ // isLoading is used to prevent flashing the "free" plan badge before we load the user's actual subscription from the database
        queryKey: ["subscription", user?.id],
        queryFn: async () => {
            return await _user.getUserSubscription();
        },
        staleTime: 0, // Always refetch to get latest subscription status
        refetchOnWindowFocus: true, // Refetch when user returns from Stripe
    })

    const currentPlan = useMemo(() => {
        return subscription?.plan as Plan || "free";
    }, [subscription])

    // Refetch subscription when returning from Stripe checkout
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('session_id')) {
            refetch();
        }
    }, [refetch]);

    useEffect(() => console.log('currentPlan: ', currentPlan), [currentPlan]);

    useEffect(() => console.log('user', user, subscription), [user, subscription]);

    const handleUpgrade = (plan: PlanDetails) => {
        setSelectedPlan(plan);
        setIsModalOpen(true);
    };


    const handleConfirmUpgrade = useMutation({
        mutationFn: async () => {
            if (!selectedPlan) return;

            // TODO: Implement actual upgrade logic with Stripe or payment provider
            console.log("Upgrading to:", selectedPlan);

            const response = await fetch('/api/hono/stripe-subscribe', {
                method: 'POST',
                body: JSON.stringify({ plan: selectedPlan.id }),
                headers: {
                    'Content-Type': 'application/json'
                }
            });


            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to create Stripe session');
            }

            if (data.sessionId) {
                // Redirect to Stripe Checkout
                window.location.href = data.url;
            }

            // For now, just close the modal
            setIsModalOpen(false);
            setSelectedPlan(null);
        },
        onError: (error) => {
            console.error("Upgrade failed:", error);
        }
    });

    return (
        <div className="px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl">
                <div className="space-y-6">
                    <div>
                        <h1 className="text-2xl font-bold text-white">Subscription</h1>
                        <p className="mt-1 text-gray-400">
                            Choose the plan that&apos;s right for you
                        </p>
                    </div>

                    {/* Current Plan Badge */}
                    <Card className="bg-gradient-to-r from-teal-500/10 to-blue-500/10 border-teal-500/20">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-400">Current Plan</p>
                                <p className="text-xl font-semibold text-white capitalize mt-1">
                                    {currentPlan}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm text-gray-400">Max Bots</p>
                                <p className="text-xl font-semibold text-white">
                                    {plans.find((p) => p.id === currentPlan)?.maxBots || 1}
                                </p>
                            </div>
                        </div>
                    </Card>

                    {/* Pricing Cards */}
                    <div className="grid gap-6 md:grid-cols-3">
                        {plans.map((plan) => {
                            const isCurrent = plan.id === currentPlan;
                            const isUpgrade = !isCurrent && plan.maxBots > (plans.find((p) => p.id === currentPlan)?.maxBots || 0);

                            const { data: _sub } = useQuery({
                                queryKey: ["stripe-subscription", plan],
                                queryFn: async () => {
                                    if (plan.id === "free") return null; // Free plan doesn't have a Stripe price
                                    const res = await _stripe.stripe.prices.retrieve(plan.id ? PLAN_PRICE_IDS[plan.id as Plan] : "");
                                    return res;
                                }
                            })

                            return (
                                <Card
                                    key={plan.id}
                                    hover
                                    className={
                                        plan.highlighted
                                            ? "border-teal-500/50 bg-gradient-to-br from-[#1e1e1e] to-teal-950/20 relative"
                                            : undefined
                                    }
                                >
                                    {plan.highlighted && (
                                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-teal-500 text-white text-xs font-semibold px-3 py-1 rounded-full">
                                            Most Popular
                                        </div>
                                    )}

                                    <div className="space-y-6">
                                        {/* Header */}
                                        <div>
                                            <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                                            <p className="mt-1 text-sm text-gray-400">{plan.description}</p>
                                        </div>

                                        {/* Price */}
                                        <div>
                                            <div className="flex items-baseline gap-1">
                                                <span className="text-4xl font-bold text-white">{`$${plan.id === 'free' ? 0 : Number(_sub?.unit_amount_decimal) / 100}`}</span>
                                                <span className="text-gray-400">/{plan.period}</span>
                                            </div>
                                        </div>

                                        {/* Features */}
                                        <ul className="space-y-3">
                                            {plan.features.map((feature, index) => (
                                                <li key={index} className="flex items-start gap-2">
                                                    <Check
                                                        className={
                                                            feature.included
                                                                ? "h-5 w-5 text-teal-500 flex-shrink-0 mt-0.5"
                                                                : "h-5 w-5 text-gray-600 flex-shrink-0 mt-0.5"
                                                        }
                                                    />
                                                    <span
                                                        className={
                                                            feature.included ? "text-gray-200" : "text-gray-500 line-through"
                                                        }
                                                    >
                                                        {feature.name}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>

                                        {/* CTA Button */}
                                        {!isFetching ? (
                                            <Button
                                                variant={plan.highlighted ? "primary" : "secondary"}
                                                className="w-full"
                                                disabled={isCurrent || (!isUpgrade && !isCurrent)}
                                                onClick={() => handleUpgrade(plan)}
                                            >
                                                {isCurrent ? "Current Plan" : isUpgrade ? "Upgrade" : "Choose Plan"}
                                            </Button>
                                        ) : (
                                            <Button variant={plan.highlighted ? "primary" : "secondary"} className="w-full" disabled>
                                                <Loader2 className="animate-spin mr-2 h-4 w-4" />
                                                Loading...
                                            </Button>
                                        )}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>

                    {/* Upgrade Confirmation Modal */}
                    <Modal
                        open={isModalOpen}
                        onClose={() => setIsModalOpen(false)}
                        title="Confirm Upgrade"
                    >
                        {selectedPlan && (
                            <div className="space-y-6">
                                <div>
                                    <p className="text-gray-300">
                                        You&apos;re about to upgrade to the{" "}
                                        <span className="font-semibold text-white">{selectedPlan.name}</span> plan.
                                    </p>
                                    <div className="mt-4 p-4 rounded-lg bg-[#252525] border border-[#2a2a2a]">
                                        <div className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Plan:</span>
                                                <span className="text-white font-medium">{selectedPlan.name}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Price:</span>
                                                <span className="text-white font-medium">
                                                    {selectedPlan.price}/{selectedPlan.period}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-400">Max Bots:</span>
                                                <span className="text-white font-medium">{selectedPlan.maxBots}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <Button
                                        variant="secondary"
                                        className="flex-1"
                                        onClick={() => setIsModalOpen(false)}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        variant="primary"
                                        className="flex-1"
                                        onClick={() => handleConfirmUpgrade.mutate()}
                                    >
                                        {handleConfirmUpgrade.isPending ? <>
                                            <Loader2 className="animate-spin mr-1 w-4 h-4" />
                                            Upgrading...
                                        </> : "Confirm Upgrade"}
                                    </Button>
                                </div>

                                <p className="text-xs text-gray-500 text-center">
                                    By upgrading, you agree to our terms of service and will be billed accordingly.
                                </p>
                            </div>
                        )}
                    </Modal>
                </div>
            </div>
        </div>

    );
}
