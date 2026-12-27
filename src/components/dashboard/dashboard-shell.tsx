"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CreditCard,
  ExternalLink,
  Factory,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ScrollText,
  Settings,
  Shirt,
  ShieldCheck,
  X,
} from "lucide-react";
import { BrandLogo, CfLinkButton } from "@/components/cf/primitives";
import { ThemeSwitcher } from "@/components/cf/theme-provider";
import { useAuth } from "@/components/cf/auth-provider";
import { CfStatusBadge, roleTone, SkeletonBlock } from "./ui";
import { cn, formatPlanLabel } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchExact?: boolean;
  badgeKey?: "notifications";
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Control Tower",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, matchExact: true },
      { href: "/dashboard/styles", label: "Styles & POs", icon: Shirt },
      { href: "/dashboard/suppliers", label: "Suppliers", icon: Factory },
      { href: "/dashboard/certificates", label: "Certificates", icon: FileCheck2 },
      { href: "/dashboard/passports", label: "Passports", icon: QrCode },
    ],
  },
  {
    label: "Operations & Trust",
    items: [
      { href: "/dashboard/billing", label: "Billing & Webhooks", icon: CreditCard },
      {
        href: "/dashboard/notifications",
        label: "Notifications",
        icon: Bell,
        badgeKey: "notifications",
      },
      { href: "/dashboard/audit-logs", label: "Audit Logs", icon: ScrollText },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, org, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [signingOut, setSigningOut] = useState(false);

  const loadUnread = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: { read?: boolean }[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.notifications)
          ? data.notifications
          : [];
      setUnreadCount(list.filter((item) => !item.read).length);
    } catch {
      // Ignore silent badge refresh error
    }
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadUnread();
    }, 0);
    return () => clearTimeout(id);
  }, [loadUnread, pathname]);

  useEffect(() => {
    const onRefresh = () => {
      void loadUnread();
    };
    window.addEventListener("tracerail:notifications-updated", onRefresh);
    return () => window.removeEventListener("tracerail:notifications-updated", onRefresh);
  }, [loadUnread]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      router.push("/auth");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-100)] text-[var(--fg-100)]">
        <div className="flex min-h-screen">
          <div className="hidden w-64 border-r border-dashed border-[var(--border-100)] p-5 lg:block space-y-4">
            <SkeletonBlock className="h-7 w-32" />
            <div className="pt-4 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-9 w-full" />
              ))}
            </div>
          </div>
          <div className="flex-1 p-6 space-y-6">
            <SkeletonBlock className="h-12 w-full" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SkeletonBlock className="h-28 w-full" />
              <SkeletonBlock className="h-28 w-full" />
              <SkeletonBlock className="h-28 w-full" />
              <SkeletonBlock className="h-28 w-full" />
            </div>
            <SkeletonBlock className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--bg-100)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-sm border border-dashed border-[var(--border-200)] bg-[var(--bg-200)] p-8 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] text-[var(--accent-100)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
            Authentication required
          </h1>
          <p className="text-sm text-[var(--fg-300)] leading-relaxed">
            Sign in or launch a 1-click demo workspace to access the TraceRail Control Tower.
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <CfLinkButton href={`/auth?next=${encodeURIComponent(pathname || "/dashboard")}`}>
              Go to Sign In
            </CfLinkButton>
            <CfLinkButton href="/" variant="secondary">
              Home
            </CfLinkButton>
          </div>
        </div>
      </div>
    );
  }

  const isActive = (item: NavItem) => {
    if (item.matchExact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const renderNavContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-dashed border-[var(--border-100)] px-5">
        <Link href="/dashboard" className="flex items-center">
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-sm p-1.5 text-[var(--fg-300)] hover:bg-[var(--bg-300)] lg:hidden cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Org mini badge */}
      <div className="border-b border-dashed border-[var(--border-100)] px-4 py-3.5">
        <div className="flex items-start gap-2.5 rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-3">
          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-100)]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-[var(--fg-200)]">
              {org?.name || "TraceRail Workspace"}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--fg-300)]">
              {org ? `${org.city} · ${org.bgmeaId}` : "EU ESPR 2027"}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation groups */}
      <nav aria-label="Dashboard navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-300)]">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "group relative flex items-center justify-between gap-2.5 rounded-sm px-3 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-[var(--bg-300)] text-[var(--fg-200)]"
                          : "text-[var(--fg-300)] hover:bg-[var(--bg-200)] hover:text-[var(--fg-100)]"
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-sm bg-[var(--accent-100)]"
                        />
                      )}
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active
                              ? "text-[var(--accent-100)]"
                              : "text-[var(--fg-300)] group-hover:text-[var(--fg-100)]"
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badgeKey === "notifications" && unreadCount > 0 && (
                        <span className="rounded-full bg-[var(--accent-100)] px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-[#fffbf5] tabular-nums">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {/* Quick public portals */}
        <div>
          <p className="mb-2 px-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-300)]">
            Live Portals
          </p>
          <ul className="space-y-0.5">
            <li>
              <Link
                href="/passport/TR-2027-DNM-884"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-sm px-3 py-1.5 text-xs text-[var(--fg-300)] hover:bg-[var(--bg-200)] hover:text-[var(--accent-muted)] transition-colors"
              >
                <span className="truncate">Live EU Passport</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </Link>
            </li>
            <li>
              <Link
                href="/upload/demo-gazipur-dyeing"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-sm px-3 py-1.5 text-xs text-[var(--fg-300)] hover:bg-[var(--bg-200)] hover:text-[var(--accent-muted)] transition-colors"
              >
                <span className="truncate">Supplier Portal</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </Link>
            </li>
          </ul>
        </div>
      </nav>

      {/* Bottom user card */}
      <div className="border-t border-dashed border-[var(--border-100)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[var(--fg-200)]">{user.name}</p>
            <p className="truncate font-mono text-[10px] text-[var(--fg-300)]">{user.email}</p>
          </div>
          <CfStatusBadge tone={roleTone(user.role)} className="uppercase">
            {user.role}
          </CfStatusBadge>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-1.5 text-xs font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors cursor-pointer disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-100)] text-[var(--fg-100)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[256px] lg:shrink-0 lg:flex-col border-r border-dashed border-[var(--border-100)] bg-[var(--bg-100)] sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-[272px] max-w-[82vw] flex-col border-r border-dashed border-[var(--border-200)] bg-[var(--bg-100)]">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-dashed border-[var(--border-100)] bg-[var(--bg-100)]/92 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[var(--border-100)] text-[var(--fg-100)] hover:bg-[var(--bg-300)] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-1 text-xs font-medium text-[var(--fg-200)] truncate">
                <Building2 className="h-3 w-3 shrink-0 text-[var(--accent-100)]" />
                <span className="truncate">{org?.name || "Apex Knitwear Ltd."}</span>
              </span>
              {org && (
                <CfStatusBadge tone="neutral" className="hidden xl:inline-flex">
                  {formatPlanLabel(org.plan)} Plan
                </CfStatusBadge>
              )}
              <CfStatusBadge tone={roleTone(user.role)} className="uppercase">
                {user.role}
              </CfStatusBadge>
              {org && (
                <CfStatusBadge
                  tone={org.billingMode === "live" ? "success" : "warning"}
                  dot
                  className="uppercase"
                >
                  {org.billingMode === "live" ? "Live Billing" : "Test Mode"}
                </CfStatusBadge>
              )}
            </div>
            <div className="flex sm:hidden items-center gap-2 min-w-0">
              <BrandLogo markOnly />
              <CfStatusBadge tone={roleTone(user.role)} className="uppercase">
                {user.role}
              </CfStatusBadge>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher />
            <Link
              href="/dashboard/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-100)] px-1 font-mono text-[9px] font-semibold leading-none text-[#fffbf5] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-3 text-xs font-medium text-[var(--fg-300)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </header>

        {/* Page body */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
