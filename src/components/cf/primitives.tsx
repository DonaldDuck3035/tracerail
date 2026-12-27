"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandLogo({
  className,
  markOnly = false,
  inverted = false,
}: {
  className?: string;
  markOnly?: boolean;
  inverted?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="5"
          fill={inverted ? "#fffbf5" : "#ff5e1f"}
        />
        <path
          d="M7 10.5H15.5M15.5 10.5L13 8M15.5 10.5L13 13"
          stroke={inverted ? "#ff5e1f" : "#fffbf5"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 17.5H12.5M12.5 17.5L15 15M12.5 17.5L15 20"
          stroke={inverted ? "#151414" : "#151414"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19.5" cy="10.5" r="2" fill={inverted ? "#151414" : "#fffbf5"} />
        <circle cx="8.5" cy="17.5" r="2" fill={inverted ? "#ff5e1f" : "#fffbf5"} />
      </svg>
      {!markOnly && (
        <span
          className={cn(
            "font-semibold tracking-[-0.03em] text-[17px] leading-none",
            inverted ? "text-[#fffbf5]" : "text-[var(--fg-200)]"
          )}
        >
          Trace<span className={inverted ? "text-[#151414]" : "text-[var(--accent-100)]"}>Rail</span>
        </span>
      )}
    </span>
  );
}

/**
 * Signature Cloudflare structural framing:
 * 1265px container with 1px dashed vertical guide rails and 8px hollow square seam nodes.
 */
export function GuideRail({
  children,
  className,
  topSeam = true,
  bottomSeam = false,
  innerClassName,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  topSeam?: boolean;
  bottomSeam?: boolean;
  innerClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("w-full px-3 sm:px-5 lg:px-8", className)}>
      <div className="relative mx-auto max-w-[1265px] border-x border-dashed border-[var(--border-100)]">
        {topSeam && (
          <>
            <div className="border-t border-dashed border-[var(--border-100)]" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-[4.5px] -top-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-[4.5px] -top-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
            />
          </>
        )}
        <div className={innerClassName}>{children}</div>
        {bottomSeam && (
          <>
            <div className="border-b border-dashed border-[var(--border-100)]" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-[4.5px] -bottom-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-[4.5px] -bottom-[4.5px] h-[8px] w-[8px] border border-[var(--border-200)] bg-[var(--bg-100)]"
            />
          </>
        )}
      </div>
    </section>
  );
}

export function HalftoneBand({ heightClass = "h-8" }: { heightClass?: string }) {
  return (
    <div className="w-full px-3 sm:px-5 lg:px-8" aria-hidden="true">
      <div
        className={cn(
          "mx-auto max-w-[1265px] border-x border-dashed border-[var(--border-100)] cf-dots-subtle opacity-60",
          heightClass
        )}
      />
    </div>
  );
}

export function Eyebrow({
  children,
  className,
  accent = false,
}: {
  children: React.ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em]",
        accent ? "text-[var(--accent-100)]" : "text-[var(--fg-300)]",
        className
      )}
    >
      {children}
    </span>
  );
}

type ButtonVariant = "primary" | "inverted" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

function getButtonClasses(variant: ButtonVariant, size: ButtonSize, className?: string) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] transition-all duration-150 cursor-pointer select-none whitespace-nowrap active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)]";
  const sizes: Record<ButtonSize, string> = {
    sm: "h-[34px] px-4 text-xs",
    md: "h-[42px] px-5 text-sm",
    lg: "h-[50px] px-6 text-[15px]",
  };
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[var(--accent-100)] text-[#fffbf5] hover:bg-[var(--accent-200)] border border-transparent",
    inverted:
      "bg-[#fffbf5] text-[#151414] hover:bg-white border border-transparent",
    secondary:
      "bg-transparent text-[var(--fg-100)] border border-[var(--border-100)] backdrop-blur-md hover:border-[var(--accent-100)] hover:text-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.06)]",
    ghost:
      "bg-transparent text-[var(--fg-300)] hover:text-[var(--fg-100)] hover:bg-[var(--bg-300)] border border-transparent",
  };
  return cn(base, sizes[size], variants[variant], className);
}

export function CfButton({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button className={getButtonClasses(variant, size, className)} {...props}>
      {children}
    </button>
  );
}

export function CfLinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <Link href={href} className={getButtonClasses(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}

export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
  size = "md",
  className,
}: {
  tabs: { id: T; label: string; badge?: string }[];
  value: T;
  onChange: (id: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] p-1",
        size === "md" ? "min-h-[50px]" : "min-h-[38px]",
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full font-medium tracking-[-0.01em] transition-all duration-150 cursor-pointer whitespace-nowrap",
              size === "md" ? "h-[40px] px-4 text-sm" : "h-[28px] px-3 text-xs",
              active
                ? "bg-[var(--accent-100)] text-[#fffbf5]"
                : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none",
                  active
                    ? "bg-[#fffbf5]/20 text-[#fffbf5]"
                    : "bg-[var(--bg-300)] text-[var(--fg-300)]"
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function StatusPill({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "success" | "warning" | "danger" | "info" | "accent" | "neutral";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    success:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400",
    warning: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300",
    danger: "border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    accent: "border-[var(--accent-100)]/40 bg-[rgba(255,94,31,0.12)] text-[var(--accent-100)]",
    neutral: "border-[var(--border-100)] bg-[var(--bg-300)] text-[var(--fg-300)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
