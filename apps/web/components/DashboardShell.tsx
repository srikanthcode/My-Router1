"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  Boxes,
  ChartColumn,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Receipt,
  ScanSearch,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { api, ApiError, cx, formatINR } from "@/lib/api";
import { useDashboardEvents } from "@/lib/useDashboardEvents";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { Badge, Button, IconButton, useToast } from "./ui";

export function getDeterministicAccountNumber(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  let hash1 = 5381;
  let hash2 = 52711;
  for (let i = 0; i < clean.length; i++) {
    const char = clean.charCodeAt(i);
    hash1 = (hash1 * 33) ^ char;
    hash2 = (hash2 * 33) ^ char;
  }
  const part1 = (Math.abs(hash1) % 9000 + 1000).toString();
  const part2 = (Math.abs(hash2) % 9000 + 1000).toString();
  return `PR-ACC-${part1}-${part2}`;
}

export function getDeterministicUserId(identifier: string): string {
  const clean = (identifier || "").trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash << 5) - hash + clean.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, "0");
  return `usr_pr_${hex}`;
}

export interface Me {
  user: { id: string; email: string; name: string; role: string; accountNumber?: string };
  balancePaise: number;
  plan: { slug: string; name: string; freeRpm: number; queuePriority: number; isProUnlimited?: boolean; expiresAt?: string | null } | null;
  astra: { active: boolean; expiresAt: string | null };
}

interface SessionState {
  me: Me | null;
  loading: boolean;
  sessionError: string | null;
  refresh: () => Promise<void>;
  clearLocalSession: () => void;
}

const AUTH_SYNC_KEY = "prorouter_auth_event";

export function broadcastAuthSync(type: "login" | "logout") {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type, ts: Date.now() }));
  } catch {
    /* ignore private mode */
  }
}

export function purgeClientAuthSecrets() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("prorouter_playground_key");
    window.localStorage.removeItem("prorouter_api_key");
    window.localStorage.removeItem("prorouter_free_requests_used");
  } catch {
    /* ignore */
  }
}

const SessionCtx = createContext<SessionState>({
  me: null,
  loading: true,
  sessionError: null,
  refresh: async () => {},
  clearLocalSession: () => {},
});
export function useSession() {
  return useContext(SessionCtx);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;

    const run = (async () => {
      try {
        const data = await api<Me>("/auth/me");
        if (data?.user) {
          setMe(data);
          setSessionError(null);
        } else {
          setMe(null);
          setSessionError(null);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setMe(null);
          setSessionError(null);
        } else {
          // Transient 502/503/504 or network drop must NEVER destroy an active session
          setSessionError(
            err instanceof ApiError
              ? err.message
              : "Connection to ProRouter API interrupted. Retrying...",
          );
        }
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = run;
    return run;
  }, []);

  const clearLocalSession = useCallback(() => {
    setMe(null);
    setSessionError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Background sliding session keep-alive every 15 minutes when tab is visible
  useEffect(() => {
    if (!me?.user) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void api("/auth/refresh", { method: "POST" }).catch((err) => {
          if (err instanceof ApiError && err.status === 401) {
            setMe(null);
          }
        });
      }
    }, 15 * 60_000);
    return () => clearInterval(interval);
  }, [me?.user?.id]);

  // Cross-tab login / logout synchronization
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== AUTH_SYNC_KEY || !e.newValue) return;
      try {
        const evt = JSON.parse(e.newValue) as { type?: string };
        if (evt.type === "logout") {
          setMe(null);
          setSessionError(null);
        } else if (evt.type === "login") {
          void refresh();
        }
      } catch {
        void refresh();
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  useDashboardEvents((evt) => {
    if (evt.type === "wallet.balance.updated" && typeof evt.data?.balancePaise === "number") {
      setMe((prev) => (prev ? { ...prev, balancePaise: evt.data.balancePaise } : null));
    } else if (evt.type === "payment.completed") {
      void refresh();
    }
  });
  return (
    <SessionCtx.Provider value={{ me, loading, sessionError, refresh, clearLocalSession }}>
      {children}
    </SessionCtx.Provider>
  );
}

const nav = [
  {
    section: "Platform", items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/chat", label: "Playground", icon: MessageSquare },
      { href: "/models", label: "Models", icon: Boxes },
    ]
  },
  {
    section: "Developer Tools", items: [
      { href: "/dashboard/keys", label: "API Keys", icon: KeyRound },
      { href: "/dashboard/activity", label: "Activity", icon: ScrollText },
      { href: "/dashboard/usage", label: "Usage", icon: ChartColumn },
      { href: "/dashboard/inspector", label: "Inspector", icon: ScanSearch },
    ]
  },
  {
    section: "Billing & Finance", items: [
      { href: "/dashboard/wallet", label: "Wallet & Billing", icon: Wallet },
      { href: "/dashboard/transactions", label: "Transactions", icon: Receipt },
      { href: "/dashboard/subscriptions", label: "Subscription Management", icon: CreditCard },
      { href: "/dashboard/referrals", label: "Referrals", icon: Users },
    ]
  },
  {
    section: "Administration", items: [
      { href: "/dashboard/admin", label: "Admin Console", icon: ShieldCheck, roles: ["admin", "support"] as const },
    ]
  },
  {
    section: "Account", items: [
      { href: "/dashboard/settings", label: "Account Settings", icon: Settings },
      { href: "/docs", label: "Documentation", icon: BookOpen },
    ]
  },
];

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: readonly string[];
};

function isActivePath(pathname: string, href: string): boolean {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate?: () => void }) {
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cx(
        "group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] transition-colors duration-200",
        active ? "bg-white/[0.06] text-fg" : "text-mut hover:bg-white/[0.04] hover:text-fg",
      )}
    >
      <span aria-hidden="true" className={cx("absolute left-0 top-1/2 h-3.5 w-0.5 -translate-y-1/2 rounded-full transition-colors duration-200", active ? "bg-accent" : "bg-transparent")} />
      <Icon className={cx("size-4 shrink-0 transition-colors duration-200", active ? "text-accent" : "text-mut2 group-hover:text-mut")} strokeWidth={1.75} aria-hidden="true" />
      {item.label}
    </Link>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { me, loading, sessionError, refresh, clearLocalSession } = useSession();
  const [drawer, setDrawer] = useState(false);
  const [notifs, setNotifs] = useState<Array<{ id: string; title: string; body: string; readAt: string | null }>>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const copyValue = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      toast.push(`Copied ${label} to clipboard`, "success");
      setTimeout(() => setCopiedField(null), 1800);
    } catch { }
  };

  useEffect(() => setDrawer(false), [pathname]);

  useEffect(() => {
    if (!me?.user) return;
    api<{ items: typeof notifs }>("/notifications").then((d) => setNotifs(Array.isArray(d?.items) ? d.items : Array.isArray(d) ? (d as any) : [])).catch(() => setNotifs([]));
  }, [me?.user?.id]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setUserOpen(false);
        setDrawer(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* always clear local state even if backend request fails */
    } finally {
      purgeClientAuthSecrets();
      broadcastAuthSync("logout");
      clearLocalSession();
      toast.push("Signed out.");
      router.push("/");
      router.refresh();
    }
  }

  const unread = (notifs || []).filter((n) => !n?.readAt).length;
  const initials = (me?.user?.name?.trim() || me?.user?.email || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const userRole = me?.user?.role || "user";
  const visibleNav = nav
    .map((s) => ({
      ...s,
      items: s.items.filter((item: NavItem) => !item.roles || item.roles.includes(userRole)),
    }))
    .filter((s) => s.items.length > 0);
  const current = visibleNav.flatMap((s) => s.items.map((i) => ({ ...i, section: s.section }))).find((i) => isActivePath(pathname, i.href));

  return (
    <div className="min-h-screen bg-ink">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-ink2 lg:flex">
        <div className="flex h-14 items-center border-b border-line px-4">
          <Logo />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
          {visibleNav.map((s) => (
            <div key={s.section} className="mb-5">
              <div className="mb-1.5 px-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-mut2">{s.section}</div>
              <div className="space-y-0.5">
                {s.items.map((item) => (
                  <NavLink key={item.href} item={item} pathname={pathname} />
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="rounded-lg border border-line bg-panel px-3 py-2.5">
            <div className="text-[11px] text-mut2">Wallet balance</div>
            <div className="font-mono text-[15px] font-semibold tabular-nums text-fg">{me ? formatINR(me.balancePaise) : "—"}</div>
            <Link href="/dashboard/wallet" className="mt-1 inline-flex items-center gap-1 text-[12px] text-accent transition-colors duration-200 hover:text-accent2">
              Add credits <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />
          <div className="fade-up absolute inset-y-0 left-0 flex w-72 flex-col overflow-y-auto border-r border-line bg-ink2">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <Logo />
              <IconButton label="Close menu" size="sm" onClick={() => setDrawer(false)}>
                <X className="size-4" aria-hidden="true" />
              </IconButton>
            </div>
            <nav className="flex-1 px-3 py-4" aria-label="Dashboard">
              {visibleNav.map((s) => (
                <div key={s.section} className="mb-5">
                  <div className="mb-1.5 px-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-mut2">{s.section}</div>
                  <div className="space-y-0.5">
                    {s.items.map((item) => (
                      <NavLink key={item.href} item={item} pathname={pathname} onNavigate={() => setDrawer(false)} />
                    ))}
                  </div>
                </div>
              ))}
            </nav>
            <div className="space-y-3 border-t border-line p-3">
              <div className="rounded-lg border border-line bg-panel px-3 py-2.5">
                <div className="text-[11px] text-mut2">Wallet balance</div>
                <div className="font-mono text-[15px] font-semibold tabular-nums text-fg">{me ? formatINR(me.balancePaise) : "—"}</div>
              </div>
              <button onClick={logout} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line2 px-3 py-2 text-[13px] text-mut transition-colors duration-200 hover:bg-white/[0.06] hover:text-fg">
                <LogOut className="size-4" aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-line bg-ink/85 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-3">
              <IconButton label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)}>
                <Menu className="size-5" aria-hidden="true" />
              </IconButton>
              {current && (
                <div className="hidden min-w-0 items-center gap-2 text-[13px] sm:flex">
                  {current.section.toLowerCase() !== current.label.toLowerCase() ? (
                    <>
                      <span className="text-mut2">{current.section}</span>
                      <span className="text-mut2" aria-hidden="true">/</span>
                    </>
                  ) : null}
                  <span className="truncate font-medium text-fg">{current.label}</span>
                </div>
              )}
              <div className="hidden items-center gap-2 xl:flex">
                {me?.plan && <Badge tone="neutral">{me.plan.name} plan</Badge>}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <Link href="/dashboard/wallet" className="hidden h-9 items-center rounded-lg border border-line px-3 font-mono text-[12.5px] tabular-nums text-fg transition-colors duration-200 hover:bg-white/[0.06] sm:inline-flex">
                {me ? formatINR(me.balancePaise) : "—"}
              </Link>
              <div className="relative" ref={notifRef}>
                <IconButton
                  label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
                  aria-expanded={notifOpen}
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    if (!notifOpen && unread) {
                      void api("/notifications/read", { method: "POST" })
                        .then(() => setNotifs((n) => n.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() }))))
                        .catch(() => { });
                    }
                  }}
                >
                  <span className="relative">
                    <Bell className="size-4" aria-hidden="true" />
                    {unread > 0 && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-accent" aria-hidden="true" />}
                  </span>
                </IconButton>
                {notifOpen && (
                  <div className="fade-up absolute right-0 top-11 z-30 w-80 rounded-xl border border-line2 bg-panel shadow-xl">
                    <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                      <span className="text-[13px] font-semibold">Notifications</span>
                      {unread > 0 && <span className="font-mono text-[11px] text-accent">{unread} unread</span>}
                    </div>
                    <div className="max-h-80 overflow-y-auto p-1.5">
                      {notifs.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 px-3 py-8 text-center text-[13px] text-mut">
                          <CheckCircle2 className="size-5 text-good" aria-hidden="true" />
                          You&apos;re all caught up.
                        </div>
                      ) : (
                        notifs.slice(0, 8).map((n) => (
                          <div key={n.id} className="rounded-lg px-3 py-2 transition-colors duration-200 hover:bg-white/[0.04]">
                            <div className="flex items-center gap-2 text-[13px] font-medium">
                              {!n.readAt && <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />}
                              {n.title}
                            </div>
                            <div className="mt-0.5 text-[12px] leading-relaxed text-mut">{n.body}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="relative" ref={userRef}>
                <button
                  onClick={() => setUserOpen((o) => !o)}
                  aria-expanded={userOpen}
                  aria-label="Account menu"
                  className="flex cursor-pointer items-center gap-2 rounded-lg p-1 pl-1.5 transition-colors duration-200 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span className="hidden max-w-[140px] truncate text-[13px] text-mut md:block">{me?.user?.name || me?.user?.email}</span>
                  <span className="flex size-7 items-center justify-center rounded-md border border-accent/30 bg-accent/10 font-mono text-[11px] font-semibold text-accent">{initials}</span>
                </button>
                {userOpen && (
                  <div className="fade-up absolute right-0 top-11 z-30 w-72 rounded-xl border border-line2 bg-panel shadow-xl">
                    <div className="border-b border-line px-4 py-3">
                      <div className="truncate text-[13px] font-medium">{me?.user?.name || "Account"}</div>
                      <div className="truncate text-[12px] text-mut2">{me?.user?.email}</div>
                      <div className="mt-2.5 space-y-1.5 rounded-lg border border-line/60 bg-white/[0.02] p-2 text-[11px] font-mono">
                        <div className="flex items-center justify-between text-mut">
                          <span className="text-[10px] uppercase tracking-wider text-mut2">Account #</span>
                          <button
                            type="button"
                            onClick={() => copyValue("Account Number", me?.user?.accountNumber || getDeterministicAccountNumber(me?.user?.email || ""))}
                            className="inline-flex cursor-pointer items-center gap-1 text-fg hover:text-accent transition-colors"
                            title="Click to copy Account Number"
                          >
                            <span className="font-semibold text-accent">{me?.user?.accountNumber || getDeterministicAccountNumber(me?.user?.email || "")}</span>
                            {copiedField === "Account Number" ? <Check className="size-3 text-good" /> : <Copy className="size-3" />}
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-mut">
                          <span className="text-[10px] uppercase tracking-wider text-mut2">User ID</span>
                          <button
                            type="button"
                            onClick={() => copyValue("User ID", me?.user?.id || getDeterministicUserId(me?.user?.email || ""))}
                            className="inline-flex cursor-pointer items-center gap-1 text-fg hover:text-accent transition-colors"
                            title="Click to copy User ID"
                          >
                            <span className="font-semibold text-fg/90">{me?.user?.id || getDeterministicUserId(me?.user?.email || "")}</span>
                            {copiedField === "User ID" ? <Check className="size-3 text-good" /> : <Copy className="size-3" />}
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="p-1.5">
                      <Link href="/dashboard/settings" onClick={() => setUserOpen(false)} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-mut transition-colors duration-200 hover:bg-white/[0.05] hover:text-fg">
                        <Settings className="size-4" strokeWidth={1.75} aria-hidden="true" /> Settings &amp; Credentials
                      </Link>
                      <Link href="/dashboard/wallet" onClick={() => setUserOpen(false)} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-mut transition-colors duration-200 hover:bg-white/[0.05] hover:text-fg">
                        <Wallet className="size-4" strokeWidth={1.75} aria-hidden="true" /> Wallet &amp; Billing
                      </Link>
                      <button onClick={logout} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] text-mut transition-colors duration-200 hover:bg-white/[0.05] hover:text-fg">
                        <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" /> Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-52 animate-pulse rounded-lg bg-white/[0.05]" />
              <div className="h-40 animate-pulse rounded-xl bg-white/[0.04]" />
            </div>
          ) : !me && sessionError ? (
            <div className="mx-auto max-w-md rounded-xl border border-line bg-panel p-8 text-center">
              <h2 className="text-lg font-semibold text-fg">Restoring session...</h2>
              <p className="mt-2 text-sm text-mut">{sessionError}</p>
              <Button variant="primary" className="mt-5" onClick={() => void refresh()}>
                Retry connection
              </Button>
            </div>
          ) : !me ? (
            <div className="mx-auto max-w-md rounded-xl border border-line bg-panel p-8 text-center">
              <h2 className="text-lg font-semibold">Sign in required</h2>
              <p className="mt-2 text-sm text-mut">You need to be signed in to access the dashboard.</p>
              <Link href="/login" className="mt-5 inline-flex h-10 items-center rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink transition-colors duration-200 hover:bg-accent2">
                Sign in
              </Link>
            </div>
          ) : (
            <>
              {sessionError && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-warn/30 bg-warn/10 px-3.5 py-2 text-xs text-fg">
                  <span>{sessionError}</span>
                  <button type="button" onClick={() => void refresh()} className="font-medium text-accent hover:underline">
                    Retry
                  </button>
                </div>
              )}
              {children}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
