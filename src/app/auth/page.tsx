"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Eye,
} from "lucide-react";
import { BrandLogo, CfButton, Eyebrow, PillTabs } from "@/components/cf/primitives";
import { ThemeSwitcher } from "@/components/cf/theme-provider";
import { useAuth } from "@/components/cf/auth-provider";
import {
  extractErrorMessage,
  FieldLabel,
  InlineBanner,
  inputClassName,
  SkeletonBlock,
} from "@/components/dashboard/ui";

type AuthTab = "login" | "signup" | "reset";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAuth();

  const initialMode = searchParams.get("mode");
  const initialTabParam = searchParams.get("tab");
  const initialTokenParam = searchParams.get("token") || "";
  const nextPath = safeNextPath(searchParams.get("next"));

  const [tab, setTab] = useState<AuthTab>(
    initialMode === "signup"
      ? "signup"
      : initialMode === "reset" || initialTabParam === "reset"
        ? "reset"
        : "login"
  );
  const [busy, setBusy] = useState(false);
  const [demoBusyRole, setDemoBusyRole] = useState<"owner" | "admin" | "auditor" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState("owner@apexknitwear.bd");
  const [loginPassword, setLoginPassword] = useState("DemoPass2027!");

  // Signup fields
  const [name, setName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [city, setCity] = useState("Gazipur");
  const [bgmeaId, setBgmeaId] = useState("");

  // Reset fields
  const [resetStep, setResetStep] = useState<"request" | "confirm">(
    initialTokenParam ? "confirm" : "request"
  );
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState(initialTokenParam);
  const [issuedDemoToken, setIssuedDemoToken] = useState<string | null>(
    initialTokenParam || null
  );
  const [newPassword, setNewPassword] = useState("");

  const switchTab = (next: AuthTab) => {
    setError(null);
    setSuccess(null);
    setTab(next);
  };

  const handleDemo = async (role: "owner" | "admin" | "auditor") => {
    setError(null);
    setSuccess(null);
    setDemoBusyRole(role);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data, "Could not start demo session."));
        return;
      }
      await refresh();
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while launching demo session. Please retry.");
    } finally {
      setDemoBusyRole(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data, "Invalid email or password."));
        return;
      }
      await refresh();
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error during sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (signupPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: signupEmail.trim(),
          password: signupPassword,
          orgName: orgName.trim(),
          city: city.trim(),
          bgmeaId: bgmeaId.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data, "Failed to create workspace."));
        return;
      }
      await refresh();
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while creating workspace. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", email: resetEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data, "Could not request password reset."));
        return;
      }
      let token: string | null = null;
      if (typeof data?.previewUrl === "string") {
        try {
          const parsed = new URL(data.previewUrl, window.location.origin);
          token = parsed.searchParams.get("token");
        } catch {
          token = null;
        }
      } else if (typeof data?.demoToken === "string") {
        token = data.demoToken;
      } else if (typeof data?.token === "string") {
        token = data.token;
      }
      if (token) {
        setIssuedDemoToken(token);
        setResetToken(token);
      }
      setResetStep("confirm");
      setSuccess(
        data?.message ||
          "If that email is registered, a single-use reset token has been generated. Complete step 2 below."
      );
    } catch {
      setError("Network error while requesting password reset.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          token: resetToken.trim(),
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractErrorMessage(data, "Reset token invalid or expired."));
        return;
      }
      setSuccess("Password updated successfully. You can now sign in with your new password.");
      setLoginPassword(newPassword);
      setResetStep("request");
      setIssuedDemoToken(null);
      setResetToken("");
      setNewPassword("");
      setTab("login");
    } catch {
      setError("Network error while confirming password reset.");
    } finally {
      setBusy(false);
    }
  };

  const demoRoles: {
    role: "owner" | "admin" | "auditor";
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ReactNode;
  }[] = [
    {
      role: "owner",
      title: "Owner — Apex Knitwear",
      subtitle: "Full access · billing, RBAC team, mint DPPs, delete",
      badge: "OWNER",
      icon: <Building2 className="h-4 w-4" />,
    },
    {
      role: "admin",
      title: "Admin — Merchandiser",
      subtitle: "Styles, suppliers, OCR verification & passport minting",
      badge: "ADMIN",
      icon: <UserCheck className="h-4 w-4" />,
    },
    {
      role: "auditor",
      title: "Auditor — Read-Only EU Buyer",
      subtitle: "Nordic Retail AB · inspect vaults, logs & proofs only",
      badge: "AUDITOR",
      icon: <Eye className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-100)] text-[var(--fg-100)] flex flex-col">
      {/* Top minimal header */}
      <header className="border-b border-dashed border-[var(--border-100)] bg-[var(--bg-100)]">
        <div className="mx-auto flex h-[68px] max-w-[1265px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center">
              <BrandLogo />
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-300)] hover:text-[var(--fg-100)] transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to site
            </Link>
          </div>
          <ThemeSwitcher />
        </div>
      </header>

      {/* Main split frame */}
      <main className="mx-auto flex w-full max-w-[1265px] flex-1 items-center px-3 py-8 sm:px-5 lg:px-8 lg:py-12">
        <div className="relative grid w-full grid-cols-1 border border-dashed border-[var(--border-100)] bg-[var(--bg-100)] lg:grid-cols-12">
          {/* Corner intersection nodes */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-[4.5px] -top-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-[4.5px] -top-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[4.5px] -left-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[4.5px] -right-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
          />

          {/* Left column: Instant Demo & Context */}
          <div className="flex flex-col justify-between border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-6 sm:p-8 lg:col-span-5 lg:border-b-0 lg:border-r lg:p-10 cf-dots-subtle">
            <div className="space-y-6 rounded-sm bg-[var(--bg-200)]/95 p-1">
              <div className="space-y-3">
                <Eyebrow accent>
                  <Sparkles className="h-3 w-3" />
                  EU ESPR 2027 · Bangladesh RMG
                </Eyebrow>
                <h1 className="text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)] leading-[1.03] sm:text-[34px]">
                  Control Tower Access
                </h1>
                <p className="text-sm leading-relaxed text-[var(--fg-300)]">
                  Manage Tier-2/3 certificates collected over WhatsApp, monitor expiry risks, and
                  mint verified Digital Product Passports for European buyers.
                </p>
              </div>

              {/* 3 Prominent 1-Click Demo Buttons */}
              <div className="space-y-2.5 pt-2">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-300)]">
                  1-Click Instant Demo Workspaces
                </p>
                {demoRoles.map((item) => {
                  const isThisBusy = demoBusyRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      disabled={demoBusyRole !== null || busy}
                      onClick={() => handleDemo(item.role)}
                      className="group flex w-full items-center justify-between gap-3 rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] px-4 py-3.5 text-left transition-all hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.05)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--accent-100)] group-hover:border-[var(--accent-100)]/40">
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[var(--fg-200)] truncate">
                              {isThisBusy ? "Launching session..." : item.title}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--fg-300)] leading-snug">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[var(--fg-300)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-100)]" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--fg-200)]">
                <ShieldCheck className="h-4 w-4 text-[var(--status-emerald)]" />
                <span>Seeded Security Controls</span>
              </div>
              <p className="font-mono text-[11px] leading-relaxed text-[var(--fg-300)]">
                HttpOnly JWT session cookies · scrypt password hashing · tenant-isolated org RLS ·
                append-only audit stream · demo password:{" "}
                <span className="text-[var(--fg-100)]">DemoPass2027!</span>
              </p>
            </div>
          </div>

          {/* Right column: Forms */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7 lg:p-12">
            <div className="mx-auto w-full max-w-md space-y-6">
              {initialMode === "demo" && (
                <InlineBanner
                  tone="info"
                  title="Ready for instant inspection"
                  message="Pick any of the 3 instant demo roles on the left (Owner, Admin, or Read-Only Auditor) to enter Apex Knitwear Ltd. immediately."
                />
              )}

              <div className="flex justify-start">
                <PillTabs<AuthTab>
                  size="sm"
                  value={tab}
                  onChange={switchTab}
                  tabs={[
                    { id: "login", label: "Sign In" },
                    { id: "signup", label: "Create Factory" },
                    { id: "reset", label: "Reset Password" },
                  ]}
                />
              </div>

              {error && (
                <InlineBanner
                  tone="error"
                  message={error}
                  onDismiss={() => setError(null)}
                />
              )}
              {success && (
                <InlineBanner
                  tone="success"
                  message={success}
                  onDismiss={() => setSuccess(null)}
                />
              )}

              {/* Login Tab */}
              {tab === "login" && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <FieldLabel htmlFor="login-email">Work Email</FieldLabel>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="owner@apexknitwear.bd"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="login-password">Password</FieldLabel>
                    <input
                      id="login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className={inputClassName}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[var(--fg-300)]">
                      <Lock className="h-3.5 w-3.5" />
                      HttpOnly encrypted session
                    </span>
                    <button
                      type="button"
                      onClick={() => switchTab("reset")}
                      className="font-medium text-[var(--accent-muted)] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <CfButton type="submit" disabled={busy || demoBusyRole !== null} className="w-full">
                    {busy ? "Signing in..." : "Sign in to Control Tower"}
                    <ArrowRight className="h-4 w-4" />
                  </CfButton>
                </form>
              )}

              {/* Sign Up Tab */}
              {tab === "signup" && (
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="signup-name">Full Name</FieldLabel>
                      <input
                        id="signup-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Tasnim Chowdhury"
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="signup-org">Factory / Buying House</FieldLabel>
                      <input
                        id="signup-org"
                        type="text"
                        required
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="Delta Apparels Ltd."
                        className={inputClassName}
                      />
                    </div>
                  </div>
                  <div>
                    <FieldLabel htmlFor="signup-email">Work Email</FieldLabel>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="compliance@delta-apparels.bd"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="signup-password" hint="min 8 chars">
                      Password
                    </FieldLabel>
                    <input
                      id="signup-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className={inputClassName}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="signup-city">City / Cluster</FieldLabel>
                      <input
                        id="signup-city"
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Gazipur / Narayanganj"
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="signup-bgmea" hint="optional">
                        BGMEA / BKMEA ID
                      </FieldLabel>
                      <input
                        id="signup-bgmea"
                        type="text"
                        value={bgmeaId}
                        onChange={(e) => setBgmeaId(e.target.value)}
                        placeholder="BGMEA-5190"
                        className={inputClassName}
                      />
                    </div>
                  </div>
                  <CfButton type="submit" disabled={busy || demoBusyRole !== null} className="w-full">
                    {busy ? "Provisioning tenant..." : "Create Tenant Workspace"}
                    <ArrowRight className="h-4 w-4" />
                  </CfButton>
                  <p className="text-center text-[11px] text-[var(--fg-300)]">
                    Creates an isolated workspace on the 14-day Pilot trial.
                  </p>
                </form>
              )}

              {/* Reset Password Tab */}
              {tab === "reset" && (
                <div className="space-y-4">
                  {resetStep === "request" ? (
                    <form onSubmit={handleResetRequest} className="space-y-4">
                      <div>
                        <FieldLabel htmlFor="reset-email">Account Email</FieldLabel>
                        <input
                          id="reset-email"
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="owner@apexknitwear.bd"
                          className={inputClassName}
                        />
                      </div>
                      <CfButton type="submit" disabled={busy} className="w-full">
                        <KeyRound className="h-4 w-4" />
                        {busy ? "Issuing token..." : "Request Single-Use Reset Token"}
                      </CfButton>
                      <button
                        type="button"
                        onClick={() => setResetStep("confirm")}
                        className="w-full text-center text-xs text-[var(--fg-300)] hover:text-[var(--fg-100)] cursor-pointer"
                      >
                        Already have a reset token? Enter it here
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleResetConfirm} className="space-y-4">
                      {issuedDemoToken && (
                        <div className="rounded-sm border border-[var(--accent-100)]/40 bg-[rgba(255,94,31,0.08)] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--accent-muted)]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Sandbox Email Delivery Preview
                          </div>
                          <p className="mt-1 font-mono text-xs text-[var(--fg-100)] break-all">
                            Token: {issuedDemoToken}
                          </p>
                        </div>
                      )}
                      <div>
                        <FieldLabel htmlFor="reset-token">Reset Token</FieldLabel>
                        <input
                          id="reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste single-use token"
                          className={`${inputClassName} font-mono text-xs`}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="reset-new-password" hint="min 8 chars">
                          New Password
                        </FieldLabel>
                        <input
                          id="reset-new-password"
                          type="password"
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Enter new password"
                          className={inputClassName}
                        />
                      </div>
                      <CfButton type="submit" disabled={busy} className="w-full">
                        {busy ? "Updating password..." : "Confirm Password Reset"}
                      </CfButton>
                      <button
                        type="button"
                        onClick={() => setResetStep("request")}
                        className="w-full text-center text-xs text-[var(--fg-300)] hover:text-[var(--fg-100)] cursor-pointer"
                      >
                        Request a new token
                      </button>
                    </form>
                  )}
                </div>
              )}

              <div className="border-t border-dashed border-[var(--border-100)] pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--fg-300)]">
                <Link href="/passport/TR-2027-DNM-884" className="hover:text-[var(--accent-muted)]">
                  Live Passport ↗
                </Link>
                <Link href="/upload/demo-gazipur-dyeing" className="hover:text-[var(--accent-muted)]">
                  Supplier Portal ↗
                </Link>
                <Link href="/status" className="hover:text-[var(--accent-muted)]">
                  System Status ↗
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-100)] flex items-center justify-center p-8">
          <div className="w-full max-w-4xl space-y-4">
            <SkeletonBlock className="h-12 w-48" />
            <SkeletonBlock className="h-[460px] w-full" />
          </div>
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
