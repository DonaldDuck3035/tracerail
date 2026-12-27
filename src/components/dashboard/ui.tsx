"use client";

import React, { useEffect, useMemo } from "react";
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CertificateStatus, StyleStatus, UserRole } from "@/lib/types";

export type BannerTone = "success" | "error" | "warning" | "info";

export function InlineBanner({
  tone = "info",
  title,
  message,
  onDismiss,
  className,
}: {
  tone?: BannerTone;
  title?: string;
  message: string;
  onDismiss?: () => void;
  className?: string;
}) {
  const styles: Record<BannerTone, { wrap: string; icon: React.ReactNode }> = {
    success: {
      wrap: "border-[var(--status-emerald)]/40 bg-[var(--status-emerald)]/10 text-[var(--fg-100)]",
      icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-emerald)]" />,
    },
    error: {
      wrap: "border-[var(--status-red)]/45 bg-[var(--status-red)]/10 text-[var(--fg-100)]",
      icon: <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-red)]" />,
    },
    warning: {
      wrap: "border-[var(--status-amber)]/45 bg-[var(--status-amber)]/10 text-[var(--fg-100)]",
      icon: <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--status-amber)]" />,
    },
    info: {
      wrap: "border-[var(--status-blue)]/40 bg-[var(--status-blue)]/10 text-[var(--fg-100)]",
      icon: <Info className="h-4 w-4 shrink-0 text-[var(--status-blue)]" />,
    },
  };

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-sm border px-4 py-3 text-sm",
        styles[tone].wrap,
        className
      )}
    >
      <span className="mt-0.5">{styles[tone].icon}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium text-[var(--fg-200)]">{title}</p>}
        <p className="text-[13px] leading-relaxed text-[var(--fg-100)] break-words">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-sm p-1 text-[var(--fg-300)] hover:bg-[var(--bg-300)] hover:text-[var(--fg-100)] transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function CfStatusBadge({
  tone = "neutral",
  children,
  dot = false,
  className,
}: {
  tone?: "success" | "warning" | "danger" | "info" | "accent" | "neutral";
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const toneClasses: Record<string, { pill: string; dot: string }> = {
    success: {
      pill: "border-[var(--status-emerald)]/35 bg-[var(--status-emerald)]/12 text-[var(--status-emerald)]",
      dot: "bg-[var(--status-emerald)]",
    },
    warning: {
      pill: "border-[var(--status-amber)]/40 bg-[var(--status-amber)]/12 text-[var(--status-amber)]",
      dot: "bg-[var(--status-amber)]",
    },
    danger: {
      pill: "border-[var(--status-red)]/40 bg-[var(--status-red)]/12 text-[var(--status-red)]",
      dot: "bg-[var(--status-red)]",
    },
    info: {
      pill: "border-[var(--status-blue)]/35 bg-[var(--status-blue)]/12 text-[var(--status-blue)]",
      dot: "bg-[var(--status-blue)]",
    },
    accent: {
      pill: "border-[var(--accent-100)]/45 bg-[rgba(255,94,31,0.12)] text-[var(--accent-muted)]",
      dot: "bg-[var(--accent-100)]",
    },
    neutral: {
      pill: "border-[var(--border-100)] bg-[var(--bg-300)] text-[var(--fg-300)]",
      dot: "bg-[var(--fg-300)]",
    },
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap",
        toneClasses[tone].pill,
        className
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", toneClasses[tone].dot)} />}
      {children}
    </span>
  );
}

export function roleTone(role: UserRole | string): "accent" | "info" | "warning" | "neutral" {
  switch (role) {
    case "owner":
      return "accent";
    case "admin":
      return "info";
    case "auditor":
      return "warning";
    default:
      return "neutral";
  }
}

export function styleStatusTone(
  status: StyleStatus
): "success" | "warning" | "danger" | "accent" {
  switch (status) {
    case "minted":
      return "accent";
    case "ready":
      return "success";
    case "at_risk":
      return "warning";
    case "blocked":
      return "danger";
  }
}

export function certStatusTone(
  status: CertificateStatus
): "success" | "warning" | "danger" | "info" | "neutral" {
  switch (status) {
    case "verified":
      return "success";
    case "expiring":
      return "warning";
    case "expired":
    case "rejected":
      return "danger";
    case "pending_review":
      return "info";
    default:
      return "neutral";
  }
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-dashed border-[var(--border-100)] pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-2">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--accent-muted)]">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-medium tracking-[-0.025em] text-[var(--fg-200)] sm:text-3xl leading-[1.08]">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--fg-300)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  accent = false,
  tone,
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  accent?: boolean;
  tone?: "success" | "warning" | "danger";
  icon?: React.ReactNode;
}) {
  const valueTone = accent
    ? "text-[#fffbf5]"
    : tone === "danger"
      ? "text-[var(--status-red)]"
      : tone === "warning"
        ? "text-[var(--status-amber)]"
        : tone === "success"
          ? "text-[var(--status-emerald)]"
          : "text-[var(--fg-200)]";

  return (
    <div
      className={cn(
        "relative flex flex-col justify-between rounded-sm border p-5 transition-colors",
        accent
          ? "border-transparent bg-[var(--accent-100)] text-[#fffbf5]"
          : "border-[var(--border-100)] bg-[var(--bg-100)] hover:border-[var(--border-200)]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            "font-mono text-[11px] font-medium uppercase tracking-[0.08em]",
            accent ? "text-[#fffbf5]/80" : "text-[var(--fg-300)]"
          )}
        >
          {label}
        </span>
        {icon && (
          <span className={cn(accent ? "text-[#fffbf5]/85" : "text-[var(--fg-300)]")}>{icon}</span>
        )}
      </div>
      <div className="mt-4">
        <p className={cn("text-3xl font-medium tracking-[-0.03em] tabular-nums leading-none", valueTone)}>
          {value}
        </p>
        {subtext && (
          <p
            className={cn(
              "mt-2 text-xs leading-snug",
              accent ? "text-[#fffbf5]/85" : "text-[var(--fg-300)]"
            )}
          >
            {subtext}
          </p>
        )}
      </div>
    </div>
  );
}

export function SectionPanel({
  title,
  eyebrow,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: string;
  eyebrow?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)]",
        className
      )}
    >
      {(title || eyebrow || actions) && (
        <div className="flex flex-col gap-3 border-b border-dashed border-[var(--border-100)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {eyebrow && (
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-300)]">
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="mt-0.5 text-[15px] font-medium tracking-[-0.015em] text-[var(--fg-200)]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-[var(--fg-300)]">{description}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "max-h-[90vh] w-full overflow-y-auto rounded-sm border border-[var(--border-200)] bg-[var(--bg-100)]",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-[var(--border-100)] px-6 py-4">
          <div>
            {eyebrow && (
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--accent-muted)]">
                {eyebrow}
              </p>
            )}
            <h3 className="mt-0.5 text-lg font-medium tracking-[-0.02em] text-[var(--fg-200)]">
              {title}
            </h3>
            {description && <p className="mt-1 text-xs text-[var(--fg-300)]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-sm p-1.5 text-[var(--fg-300)] hover:bg-[var(--bg-300)] hover:text-[var(--fg-100)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] px-6 py-12 text-center">
      {icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] text-[var(--fg-300)]">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-[var(--fg-200)]">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--fg-300)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-sm bg-[var(--bg-300)]", className)} />;
}

export function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--fg-100)]"
    >
      <span>{children}</span>
      {hint && <span className="font-mono text-[10px] font-normal text-[var(--fg-300)]">{hint}</span>}
    </label>
  );
}

export const inputClassName =
  "w-full rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-2 text-sm text-[var(--fg-100)] placeholder:text-[var(--fg-300)]/70 outline-none transition-colors focus:border-[var(--accent-100)] focus:bg-[var(--bg-100)] disabled:opacity-50 disabled:cursor-not-allowed";

export const selectClassName =
  "w-full rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-2 text-sm text-[var(--fg-100)] outline-none transition-colors focus:border-[var(--accent-100)] focus:bg-[var(--bg-100)] disabled:opacity-50 disabled:cursor-not-allowed";

export function ReadOnlyNotice({
  message = "Read-only Auditor access is active. Mutating actions are locked for EU buyer verification sessions.",
}: {
  message?: string;
}) {
  return (
    <InlineBanner
      tone="warning"
      title="Auditor Read-Only Mode"
      message={message}
    />
  );
}

/**
 * Deterministic inline SVG QR-style matrix for passport cards inside the console.
 */
export function QrMatrixSvg({
  value,
  size = 120,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const modules = 21;
  const cells = useMemo(() => {
    const grid: boolean[][] = Array.from({ length: modules }, () =>
      Array.from({ length: modules }, () => false)
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r += 1) {
        for (let c = 0; c < 7; c += 1) {
          const edge = r === 0 || r === 6 || c === 0 || c === 6;
          const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = edge || core;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, modules - 7);
    drawFinder(modules - 7, 0);

    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    const nextBit = (r: number, c: number) => {
      seed ^= (r * 31 + c * 17) & 0xff;
      seed = Math.imul(seed ^ (seed >>> 13), 1597334677);
      return ((seed >>> 24) & 1) === 1;
    };

    for (let r = 0; r < modules; r += 1) {
      for (let c = 0; c < modules; c += 1) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= modules - 8;
        const inBottomLeft = r >= modules - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        if (r === 6 || c === 6) {
          grid[r][c] = (r + c) % 2 === 0;
        } else {
          grid[r][c] = nextBit(r, c);
        }
      }
    }

    const rects: { x: number; y: number }[] = [];
    for (let r = 0; r < modules; r += 1) {
      for (let c = 0; c < modules; c += 1) {
        if (grid[r][c]) rects.push({ x: c, y: r });
      }
    }
    return rects;
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${modules + 4} ${modules + 4}`}
      role="img"
      aria-label={`QR verification code for ${value}`}
      className={cn("rounded-xs bg-[#fffbf5] p-1.5 border border-[var(--border-100)]", className)}
    >
      <rect x="-2" y="-2" width={modules + 4} height={modules + 4} fill="#fffbf5" />
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width="0.96"
          height="0.96"
          rx="0.08"
          fill="#151414"
        />
      ))}
    </svg>
  );
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function extractErrorMessage(payload: unknown, fallback = "Something went wrong. Please try again."): string {
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.error === "string" && obj.error.trim()) return obj.error;
    if (typeof obj.message === "string" && obj.message.trim()) return obj.message;
  }
  return fallback;
}
