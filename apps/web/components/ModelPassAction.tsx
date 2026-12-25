"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LockOpen } from "lucide-react";
import { cx } from "@/lib/api";
import { isUnlimitedPassEligibleModel, UNLIMITED_PASS_MODEL_COUNT } from "@/lib/server-api";

export interface UnlimitedPassStatus {
  loaded: boolean;
  isSignedIn: boolean;
  planSlug: string;
  hasAllModelsPass: boolean;
  hasDeepSeekLaunchPass: boolean;
  expiresAt: string | null;
  checkoutHref: string;
}

const DEFAULT_PASS_CHECKOUT = "/dashboard/subscriptions?plan=unlimited-5day-100";

function buildPassHref(isSignedIn: boolean): string {
  return isSignedIn
    ? DEFAULT_PASS_CHECKOUT
    : `/signup?next=${encodeURIComponent(DEFAULT_PASS_CHECKOUT)}`;
}

/**
 * Queries `/api/auth/me` once on mount so public model listings and detail
 * pages reflect whether the visitor has unlocked the 5-day ₹100 pass.
 */
export function useUnlimitedPassStatus(): UnlimitedPassStatus {
  const [state, setState] = useState<UnlimitedPassStatus>({
    loaded: false,
    isSignedIn: false,
    planSlug: "free",
    hasAllModelsPass: false,
    hasDeepSeekLaunchPass: false,
    expiresAt: null,
    checkoutHref: buildPassHref(false),
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json().catch(() => null)) as {
          user?: { id?: string } | null;
          plan?: { slug?: string; isProUnlimited?: boolean; expiresAt?: string | null } | null;
        } | null;
      })
      .then((data) => {
        if (cancelled) return;
        const isSignedIn = Boolean(data?.user?.id);
        const planSlug = data?.plan?.slug || "free";
        const hasAllModelsPass = Boolean(
          isSignedIn &&
            (planSlug === "unlimited-5day-100" ||
              planSlug === "pro-unlimited" ||
              (data?.plan?.isProUnlimited && planSlug !== "deepseek-launch-1")),
        );
        const hasDeepSeekLaunchPass = Boolean(isSignedIn && planSlug === "deepseek-launch-1");
        setState({
          loaded: true,
          isSignedIn,
          planSlug,
          hasAllModelsPass,
          hasDeepSeekLaunchPass,
          expiresAt: data?.plan?.expiresAt ?? null,
          checkoutHref: buildPassHref(isSignedIn),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setState((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

export function ModelPassAction({
  modelSlug,
  modelName,
  totalModelsCount = UNLIMITED_PASS_MODEL_COUNT,
  className,
}: {
  modelSlug: string;
  modelName: string;
  totalModelsCount?: number;
  className?: string;
}) {
  const pass = useUnlimitedPassStatus();
  if (!isUnlimitedPassEligibleModel(modelSlug)) {
    return null;
  }
  const isModelUnlocked =
    pass.hasAllModelsPass ||
    (pass.hasDeepSeekLaunchPass && modelSlug === "deepseek-v4.1-flash-1214-free");

  if (isModelUnlocked) {
    return (
      <Link
        href="/dashboard/subscriptions"
        title={`${modelName} is unlocked for unlimited usage`}
        className={cx(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border border-good/40 bg-good/10 px-3.5 text-[13px] font-semibold text-good transition-colors hover:bg-good/15",
          className,
        )}
      >
        <Check className="size-3.5" aria-hidden="true" />
        <span>Unlocked · Unlimited</span>
      </Link>
    );
  }

  return (
    <Link
      href={pass.checkoutHref}
      title={`Pay ₹100 to unlock ${modelName} + ${totalModelsCount} curated & Sybil models unlimited for 5 days`}
      className={cx(
        "inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/12 px-3.5 text-[13px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink",
        className,
      )}
    >
      <LockOpen className="size-3.5" aria-hidden="true" />
      <span>Buy Unlimited · ₹100</span>
    </Link>
  );
}
