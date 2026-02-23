"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { Profile } from "@/types";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ToastContainer } from "@/components/ui/toast-container";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { User, Mail, Shield, CreditCard } from "lucide-react";
import { UserAuth } from "@/components/contexts/AuthContextProvider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserClientController } from "@/controllers/User/_clientController";
import moment from "moment";

/**
 * Settings page — user profile and account management.
 */
export default function SettingsPage() {
  const supabase = createClient();
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const queryClient = useQueryClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const { user } = UserAuth();

  useEffect(() => {
    async function loadProfile() {

      setEmail(user?.email || "");

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user?.id)
        .single();

      if (data) {
        setProfile(data as Profile);
        setDisplayName(data.display_name || "");
      }

      setLoading(false);
    }

    loadProfile();
  }, [supabase, router, user]);


  const _user = new UserClientController();

  const { data, isLoading, isFetching } = useQuery({ // isLoading is used to prevent flashing the "free" plan badge before we load the user's actual subscription from the database
    queryKey: ["subscription", user?.id],
    queryFn: async () => {
      return await _user.getUserSubscription();
    },
    enabled: Boolean(user?.id),
  })

  useEffect(() => console.log("Subscription data:", data), [data]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;

    setSaving(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: displayName.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id);

      if (error) throw error;

      addToast("Profile updated successfully", "success");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update profile";
      addToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/");
  }

  async function handleCancelSubscription() {
    if (!user?.id) return;
    if (!subscription?.stripe_subscription_id) {
      addToast("No active subscription found", "error");
      return;
    }

    setCanceling(true);

    try {
      const response = await fetch("/api/hono/stripe-cancel-subscription", {
        method: "POST",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || (result && result.success === false)) {
        throw new Error(result?.error || "Failed to cancel subscription");
      }

      addToast("Cancellation scheduled for end of billing period", "success");
      setCancelOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["subscription", user?.id] });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to cancel subscription";
      addToast(message, "error");
    } finally {
      setCanceling(false);
    }
  }

  const planLabel: Record<string, string> = {
    free: "Free",
    starter: "Starter",
    pro: "Pro",
    enterprise: "Enterprise",
  };

  const planColors: Record<string, string> = {
    free: "text-gray-400 bg-gray-500/10",
    starter: "text-blue-400 bg-blue-500/10",
    pro: "text-teal-400 bg-teal-500/10",
    enterprise: "text-purple-400 bg-purple-500/10",
  };

  const subscription = data as {
    plan?: string;
    status?: string;
    current_period_start?: string | null;
    current_period_end?: string | null;
    cancel_at_period_end?: boolean | null;
    stripe_subscription_id?: string | null;
  } | null;

  const currentPlan = (subscription?.plan || "free") as string;
  const subscriptionLoading = isLoading || isFetching;
  const isPaidPlan = currentPlan !== "free";
  const isCancellationScheduled = Boolean(subscription?.cancel_at_period_end);



  const billingPeriod = subscription?.current_period_start && subscription?.current_period_end
    ? `${moment(subscription.current_period_start).format("MMM D, YYYY")} - ${moment(subscription.current_period_end).format("MMM D, YYYY")}`
    : "—";

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your account and preferences.
          </p>
        </div>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile */}
            <Card>
              <div className="flex items-center gap-2 mb-4">
                <User className="h-4 w-4 text-teal-400" />
                <h2 className="text-sm font-medium text-white">Profile</h2>
              </div>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5">
                    Email
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] bg-[#151515] px-3 py-2.5 text-sm text-gray-400">
                    <Mail className="h-4 w-4" />
                    {email}
                  </div>
                </div>
                <Input
                  label="Display Name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" loading={saving}>
                    Save Changes
                  </Button>
                </div>
              </form>
            </Card>

            {/* Plan */}
            <Card>
              <div className="flex items-center gap-2 mb-4">
                <CreditCard className="h-4 w-4 text-teal-400" />
                <h2 className="text-sm font-medium text-white">Plan</h2>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${planColors[currentPlan] || planColors.free}`}
              >
                {planLabel[currentPlan] || "Free"}
              </span>
              <div className="flex items-center justify-between gap-4">
                {currentPlan !== "free" && (
                  <>
                    <div className="mt-3 space-y-1 text-sm text-gray-400">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-500">Billing period:</span>
                          {subscriptionLoading ? (
                            <Skeleton className="h-4 w-36" />
                          ) : (
                            <span>{billingPeriod}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-500">
                            {isCancellationScheduled ? "Ends on:" : "Renews on:"}
                          </span>
                          {subscriptionLoading ? (
                            <Skeleton className="h-4 w-24" />
                          ) : (
                            <span>{moment(subscription?.current_period_end).format("MMM D, YYYY")}</span>
                          )}
                        </div>
                        {isCancellationScheduled && (
                          <div className="text-xs text-amber-300/80">
                            Cancellation scheduled at period end.
                          </div>
                        )}
                      </div>

                    </div>
                    <div className="flex items-center">
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={!isPaidPlan || subscriptionLoading || isCancellationScheduled}
                        onClick={() => setCancelOpen(true)}
                      >
                        {isCancellationScheduled ? "Cancellation Scheduled" : "Cancel Plan"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </Card>

            {/* Security */}
            <Card>
              <div className="flex items-center gap-2 mb-4">
                <Shield className="h-4 w-4 text-teal-400" />
                <h2 className="text-sm font-medium text-white">Account</h2>
              </div>
              <Button variant="danger" size="sm" onClick={handleSignOut}>
                Sign Out
              </Button>
            </Card>
          </div>
        )}
      </div>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel subscription"
      >
        <p className="text-sm text-gray-400">
          Your plan will remain active until the end of the current billing
          period. You can keep using all paid features until then.
        </p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCancelOpen(false)}
            disabled={canceling}
          >
            Keep plan
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={canceling}
            onClick={handleCancelSubscription}
          >
            Cancel plan
          </Button>
        </div>
      </Modal>
    </div>
  );
}
