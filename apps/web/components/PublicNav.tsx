"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "@/lib/api";

const primaryLinks = [
  { href: "/models", label: "Models" },
  { href: "/providers", label: "Providers" },
  { href: "/pricing", label: "Pricing" },
  { href: "/chat", label: "Playground" },
  { href: "/compare", label: "Compare" },
  { href: "/docs", label: "Docs" },
];

const resourceLinks = [
  { href: "/free-ai-models", label: "Free AI Models", desc: "1M daily free tokens & active New Year unlimited models" },
  { href: "/pricing-calculator", label: "Pricing Calculator", desc: "Estimate monthly & annual API spend" },
  { href: "/model-benchmarks", label: "Benchmarks", desc: "Verified throughput and evaluation notes" },
  { href: "/rankings", label: "Rankings", desc: "Catalog rankings across categories" },
  { href: "/status", label: "System Status", desc: "Live gateway & upstream provider health" },
  { href: "/changelog", label: "Changelog", desc: "Platform releases and catalog updates" },
];

export function PublicNav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [me, setMe] = useState<{ user: { role: string } | null } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => {
        if (r.ok) return r.json();
        if (r.status === 401) return null;
        return undefined;
      })
      .then((data) => {
        if (data !== undefined) setMe(data);
      })
      .catch(() => { });
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
    setResourcesOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setResourcesOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setResourcesOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const isResourceActive = resourceLinks.some((r) => pathname.startsWith(r.href));

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {primaryLinks.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "rounded-md px-2.5 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                    active ? "bg-panel2 text-fg" : "text-mut hover:bg-panel2/70 hover:text-fg",
                  )}
                >
                  {l.label}
                </Link>
              );
            })}

            {/* Resources Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={resourcesOpen}
                aria-haspopup="menu"
                onClick={() => setResourcesOpen((o) => !o)}
                className={cx(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium transition-colors duration-150",
                  isResourceActive || resourcesOpen
                    ? "bg-panel2 text-fg"
                    : "text-mut hover:bg-panel2/70 hover:text-fg",
                )}
              >
                <span>Resources</span>
                <ChevronDown
                  className={cx("size-3.5 transition-transform duration-150", resourcesOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </button>

              {resourcesOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-1.5 w-72 rounded-lg border border-line bg-panel p-1.5 shadow-lg"
                >
                  {resourceLinks.map((item) => {
                    const active = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        className={cx(
                          "block rounded-md px-3 py-2 transition-colors duration-150",
                          active ? "bg-panel2 text-fg" : "hover:bg-panel2/70",
                        )}
                      >
                        <div className="text-[13px] font-medium text-fg">{item.label}</div>
                        <div className="text-[11.5px] text-mut2">{item.desc}</div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle />
          {me?.user ? (
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-md bg-accent px-3.5 text-[13.5px] font-medium text-accent-ink transition-colors duration-150 hover:bg-accent2"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-md px-3 text-[13.5px] font-medium text-mut transition-colors duration-150 hover:text-fg"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-9 items-center rounded-md bg-accent px-3.5 text-[13.5px] font-medium text-accent-ink transition-colors duration-150 hover:bg-accent2"
              >
                Get API Key
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle compact />
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-md border border-line text-mut transition-colors duration-150 hover:text-fg"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-line bg-ink2 px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {primaryLinks.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "rounded-md px-3 py-2.5 text-[14px] font-medium transition-colors duration-150",
                    active ? "bg-panel text-fg border border-line" : "text-mut hover:bg-panel2 hover:text-fg",
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
            <div className="mt-2 pt-2 border-t border-line">
              <div className="px-3 pb-1 font-mono text-[11px] uppercase tracking-wider text-mut2">Resources</div>
              {resourceLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="block rounded-md px-3 py-2 text-[13.5px] text-mut hover:bg-panel2 hover:text-fg"
                >
                  {l.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
              {me?.user ? (
                <Link
                  href="/dashboard"
                  className="flex-1 rounded-md bg-accent px-3 py-2.5 text-center text-[13.5px] font-medium text-accent-ink"
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="flex-1 rounded-md border border-line2 bg-panel px-3 py-2.5 text-center text-[13.5px] font-medium text-fg"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    className="flex-1 rounded-md bg-accent px-3 py-2.5 text-center text-[13.5px] font-medium text-accent-ink"
                  >
                    Get API Key
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
