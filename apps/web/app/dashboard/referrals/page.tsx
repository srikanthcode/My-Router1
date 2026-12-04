"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Coins, Gift, Sparkles, UserCheck, Users } from "lucide-react";
import { ApiError, api, timeAgo } from "@/lib/api";
import { Badge, Button, Card, EmptyState, Input, Skeleton, useToast } from "@/components/ui";

interface ReferralHistoryItem {
  id: string;
  date: string;
  status: string;
  tokensAwarded: number;
}

interface ReferralLedgerItem {
  id: string;
  deltaTokens: number;
  balanceAfterTokens: number;
  reason: string;
  referenceId: string;
  createdAt: string;
}

interface ReferralDashboardData {
  referralCode: string;
  sharePath: string;
  referralUrl: string;
  rewardPerReferralTokens: number;
  successfulReferrals: number;
  pendingReferrals: number;
  lifetimeReferralTokensEarned: number;
  spendableReferralTokens: number;
  reservedReferralTokens: number;
  spentReferralTokens: number;
  eligibleModels: string[];
  history: ReferralHistoryItem[];
  ledger: ReferralLedgerItem[];
}

const linkButtonSecondary =
  "inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-line2 bg-panel2 px-3.5 text-[13px] font-medium text-fg transition-colors duration-200 hover:border-accent/40 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default function ReferralsPage() {
  const toast = useToast();
  const [data, setData] = useState<ReferralDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<ReferralDashboardData>("/referrals/me");
      setData(res);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load referral details.");
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  const shareUrl = data
    ? origin && !origin.includes("localhost")
      ? `${origin}${data.sharePath}`
      : data.referralUrl || `${origin}${data.sharePath}`
    : "";

  async function copyReferralLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.push("Referral link copied.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.push("Could not copy link automatically.", "error");
    }
  }

  if (error) {
    return (
      <div className="rounded-xl border border-bad/30 bg-bad/10 p-4 text-sm text-bad" role="alert">
        {error}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="fade-up mx-auto max-w-5xl space-y-6 pb-12">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">Referrals</h1>
          <Badge tone="accent">+1,000,000 Tokens / Friend</Badge>
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-mut">
          Invite a friend to ProRouter. When they create a new account through your link and sign in for the first time,
          you earn 1,000,000 free tokens.
        </p>
      </div>

      {/* KPI Summary Grid: Separates Lifetime Earnings from Spendable Balance */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-mut2">Successful Referrals</div>
            <UserCheck className="size-3.5 shrink-0 text-mut2" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-fg">
            {data.successfulReferrals.toLocaleString()}
          </div>
          <div className="mt-1 text-[11.5px] text-mut2">
            {data.pendingReferrals > 0 ? `${data.pendingReferrals} pending first sign-in` : "Verified completed signups"}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-mut2">Lifetime Referral Earnings</div>
            <Sparkles className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-fg">
            {data.lifetimeReferralTokensEarned.toLocaleString()}
          </div>
          <div className="mt-1 text-[11.5px] text-mut2">Total cumulative referral tokens earned</div>
        </Card>

        <Card className="border-accent/30 bg-accent/[0.02] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-accent">Spendable Token Balance</div>
            <Coins className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-good">
            {data.spendableReferralTokens.toLocaleString()}
          </div>
          <div className="mt-1 text-[11.5px] text-mut2">
            Remaining free tokens · {data.spentReferralTokens.toLocaleString()} used
          </div>
        </Card>
      </div>

      {/* Permanent Referral Link Box */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="size-4 text-accent" />
            <h2 className="text-sm font-semibold text-fg">Your Permanent Referral Link</h2>
          </div>
          <Badge tone="good">Active · Code {data.referralCode}</Badge>
        </div>

        <p className="mt-2 text-xs text-mut">
          This link is permanent to your account and works across refreshes and devices. Each new user who registers
          and signs in earns you{" "}
          <strong className="font-mono text-fg">{data.rewardPerReferralTokens.toLocaleString()}</strong> free tokens.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <Input
              readOnly
              value={shareUrl}
              aria-label="Your referral link"
              className="font-mono text-[12.5px] text-fg"
            />
          </div>
          <Button type="button" onClick={() => void copyReferralLink()} className="shrink-0 gap-1.5">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Build with ProRouter — one OpenAI-compatible API for frontier AI models. Create a new account via my link: ${shareUrl}`,
              )}`}
              target="_blank"
              rel="noreferrer"
              className={linkButtonSecondary}
            >
              Share on WhatsApp
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                "Build with ProRouter — one API for frontier AI models:",
              )}&url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noreferrer"
              className={linkButtonSecondary}
            >
              Share on X
            </a>
          </div>
          <div className="text-[11.5px] text-mut2">
            Eligible models:{" "}
            <span className="font-mono text-fg">{data.eligibleModels.join(", ")}</span>
          </div>
        </div>
      </Card>

      {/* Referral History (Strictly privacy-safe: Date, Status, Tokens Awarded) */}
      <Card>
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold text-fg">Referral History</h2>
          <p className="mt-0.5 text-[12.5px] text-mut">
            One reward per newly invited account after its first verified sign-in. Invitee private account details are hidden.
          </p>
        </div>
        {data.history.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="size-6" strokeWidth={1.75} />}
              title="No referrals yet"
              body="Copy and share your permanent referral link above to start earning 1,000,000 free tokens per qualified signup."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-mut2">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Tokens Awarded</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((item) => (
                  <tr key={item.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
                    <td className="whitespace-nowrap px-5 py-2.5 text-mut">
                      {new Date(item.date).toLocaleDateString("en-IN", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      <span className="text-[11px] text-mut2">({timeAgo(item.date)})</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={item.status === "rewarded" ? "good" : item.status === "pending" ? "accent" : "neutral"}>
                        {item.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-good">
                      {item.tokensAwarded > 0 ? `+${item.tokensAwarded.toLocaleString()}` : "0"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Promotional Token Activity Ledger */}
      {data.ledger.length > 0 && (
        <Card>
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-sm font-semibold text-fg">Promotional Token Ledger</h2>
            <p className="mt-0.5 text-[12.5px] text-mut">
              Append-only record of referral token rewards and API token consumption.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-mut2">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">When</th>
                  <th className="px-3 py-2.5 font-medium">Reason</th>
                  <th className="px-3 py-2.5 font-medium">Token Change</th>
                  <th className="px-5 py-2.5 font-medium text-right">Spendable After</th>
                </tr>
              </thead>
              <tbody>
                {data.ledger.map((row) => (
                  <tr key={row.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
                    <td className="whitespace-nowrap px-5 py-2.5 text-mut">{timeAgo(row.createdAt)}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={row.deltaTokens >= 0 ? "good" : "neutral"}>{row.reason}</Badge>
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 font-mono tabular-nums ${
                        row.deltaTokens >= 0 ? "text-good" : "text-bad"
                      }`}
                    >
                      {row.deltaTokens >= 0 ? "+" : ""}
                      {row.deltaTokens.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono tabular-nums text-fg">
                      {row.balanceAfterTokens.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
