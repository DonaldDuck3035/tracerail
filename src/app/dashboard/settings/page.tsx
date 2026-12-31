"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  Download,
  ExternalLink,
  MailCheck,
  Save,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  CfStatusBadge,
  extractErrorMessage,
  FieldLabel,
  InlineBanner,
  inputClassName,
  Modal,
  PageHeader,
  ReadOnlyNotice,
  roleTone,
  SectionPanel,
  selectClassName,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type { SafeUser, UserRole } from "@/lib/types";

function isSafeHref(url: string): boolean {
  return /^(\/(?!\/)|https?:\/\/)/i.test(url);
}

function unwrapTeam(payload: unknown): SafeUser[] {
  if (Array.isArray(payload)) return payload as SafeUser[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.members)) return rec.members as SafeUser[];
    if (Array.isArray(rec.users)) return rec.users as SafeUser[];
    if (Array.isArray(rec.team)) return rec.team as SafeUser[];
  }
  return [];
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, org, refresh } = useAuth();
  const isOwner = user?.role === "owner";
  const isAuditor = user?.role === "auditor";

  const [banner, setBanner] = useState<{ tone: "success" | "error" | "warning"; message: string } | null>(null);
  const [previewLink, setPreviewLink] = useState<{ label: string; url: string } | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);

  // Org editor (derived from auth org until edited)
  const [orgNameDraft, setOrgNameDraft] = useState<string | null>(null);
  const [orgCityDraft, setOrgCityDraft] = useState<string | null>(null);
  const [bgmeaIdDraft, setBgmeaIdDraft] = useState<string | null>(null);
  const orgName = orgNameDraft ?? org?.name ?? "";
  const orgCity = orgCityDraft ?? org?.city ?? "";
  const bgmeaId = bgmeaIdDraft ?? org?.bgmeaId ?? "";
  const [savingOrg, setSavingOrg] = useState(false);

  // Team manager
  const [team, setTeam] = useState<SafeUser[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invTitle, setInvTitle] = useState("Compliance Analyst");
  const [invRole, setInvRole] = useState<UserRole>("member");
  const [inviting, setInviting] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  // Danger zone
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoadingTeam(true);
    try {
      const res = await fetch("/api/team", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load team roster."));
      }
      setTeam(unwrapTeam(data));
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load workspace team.",
      });
    } finally {
      setLoadingTeam(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadTeam();
    }, 0);
    return () => clearTimeout(id);
  }, [loadTeam]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const verified = new URLSearchParams(window.location.search).get("verified");
    if (verified !== "1" && verified !== "error") return;
    const id = setTimeout(() => {
      if (verified === "1") {
        setBanner({
          tone: "success",
          message: "Your email address has been verified.",
        });
        void refresh();
        void loadTeam();
      } else {
        setBanner({
          tone: "error",
          message: "Email verification link is invalid or expired. Request a new link below.",
        });
      }
    }, 0);
    return () => clearTimeout(id);
  }, [refresh, loadTeam]);

  const handleRequestVerifyEmail = async () => {
    setBanner(null);
    setPreviewLink(null);
    setSendingVerify(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setBanner({
          tone: "error",
          message: extractErrorMessage(data, "Failed to request verification email."),
        });
        return;
      }
      if (data.alreadyVerified) {
        setBanner({ tone: "success", message: "Your email address is already verified." });
        await refresh();
        await loadTeam();
        return;
      }
      setBanner({
        tone: "success",
        message:
          typeof data.message === "string" && data.message.trim()
            ? data.message
            : "Verification email sent. Open the link to verify your account.",
      });
      if (typeof data.previewUrl === "string" && isSafeHref(data.previewUrl)) {
        setPreviewLink({
          label: "Local verification preview",
          url: data.previewUrl,
        });
      }
    } catch {
      setBanner({ tone: "error", message: "Network error while requesting verification email." });
    } finally {
      setSendingVerify(false);
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setPreviewLink(null);
    setSavingOrg(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgName: orgName.trim(),
          name: orgName.trim(),
          city: orgCity.trim(),
          bgmeaId: bgmeaId.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to update organization.") });
        return;
      }
      await refresh();
      setBanner({ tone: "success", message: "Organization profile updated." });
    } catch {
      setBanner({ tone: "error", message: "Network error while saving organization details." });
    } finally {
      setSavingOrg(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setPreviewLink(null);
    setInviting(true);
    const invitedEmail = invEmail.trim();
    const invitedRole = invRole;
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: invName.trim(),
          email: invitedEmail,
          title: invTitle.trim(),
          role: invitedRole,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to invite team member.") });
        return;
      }
      setInviteOpen(false);
      setInvName("");
      setInvEmail("");
      setBanner({
        tone: "success",
        message: `Invited ${invitedEmail} with role ${invitedRole}.`,
      });
      if (typeof data.invitePreviewUrl === "string" && isSafeHref(data.invitePreviewUrl)) {
        setPreviewLink({
          label: `Invite activation preview for ${invitedEmail}`,
          url: data.invitePreviewUrl,
        });
      }
      await loadTeam();
    } catch {
      setBanner({ tone: "error", message: "Network error while inviting member." });
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (member: SafeUser, nextRole: UserRole) => {
    setBanner(null);
    setPreviewLink(null);
    setUpdatingRoleId(member.id);
    try {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.id, id: member.id, role: nextRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Role update rejected.") });
        return;
      }
      setBanner({ tone: "success", message: `Updated ${member.name}'s role to ${nextRole}.` });
      await loadTeam();
    } catch {
      setBanner({ tone: "error", message: "Network error while updating member role." });
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleExport = async () => {
    setBanner(null);
    setPreviewLink(null);
    try {
      const res = await fetch("/api/account?export=json", { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setBanner({ tone: "error", message: extractErrorMessage(d, "Export failed.") });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tracerail-workspace-${org?.slug || "export"}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBanner({ tone: "success", message: "Workspace JSON backup downloaded." });
    } catch {
      setBanner({ tone: "error", message: "Network error while exporting workspace data." });
    }
  };

  const handleDeleteWorkspace = async () => {
    if (confirmText !== "DELETE") return;
    setBanner(null);
    setPreviewLink(null);
    setDeleting(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, confirmText: "DELETE" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Could not delete workspace.") });
        return;
      }
      setDeleteOpen(false);
      await refresh();
      router.push("/auth");
    } catch {
      setBanner({ tone: "error", message: "Network error while deleting workspace." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant Controls & RBAC"
        title="Workspace Settings"
        description="Configure factory identity, manage RBAC team permissions, export JSON backups, and handle tenant lifecycle."
      />

      {isAuditor && <ReadOnlyNotice />}

      {banner && (
        <div className="space-y-2">
          <InlineBanner
            tone={banner.tone}
            message={banner.message}
            onDismiss={() => {
              setBanner(null);
              setPreviewLink(null);
            }}
          />
          {previewLink && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-dashed border-[var(--border-200)] bg-[var(--bg-200)] px-4 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="text-[var(--fg-300)]">{previewLink.label}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--fg-100)]">
                  {previewLink.url}
                </p>
              </div>
              <a
                href={previewLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-[34px] shrink-0 items-center justify-center gap-2 rounded-full border border-[var(--border-100)] bg-transparent px-4 text-xs font-medium tracking-[-0.01em] text-[var(--accent-muted)] backdrop-blur-md transition-all duration-150 select-none hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.06)] hover:text-[var(--accent-100)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)] whitespace-nowrap"
              >
                Open link
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Organization Details */}
      <SectionPanel
        eyebrow="Organization Profile"
        title="Factory & Export Identity"
        description="Displayed on minted EU ESPR 2027 Digital Product Passports and supplier upload headers."
        actions={<Building2 className="h-4 w-4 text-[var(--fg-300)]" />}
      >
        <form onSubmit={handleSaveOrg} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <FieldLabel htmlFor="org-name">Organization Name</FieldLabel>
              <input
                id="org-name"
                required
                disabled={!isOwner}
                value={orgName}
                onChange={(e) => setOrgNameDraft(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="org-city">City / Cluster</FieldLabel>
              <input
                id="org-city"
                required
                disabled={!isOwner}
                value={orgCity}
                onChange={(e) => setOrgCityDraft(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="org-bgmea">BGMEA / BKMEA ID</FieldLabel>
              <input
                id="org-bgmea"
                required
                disabled={!isOwner}
                value={bgmeaId}
                onChange={(e) => setBgmeaIdDraft(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            {!isOwner ? (
              <p className="text-xs text-[var(--fg-300)]">
                Only workspace <span className="font-mono text-[var(--fg-100)]">owner</span> can
                edit organization metadata.
              </p>
            ) : (
              <span />
            )}
            <CfButton type="submit" size="sm" disabled={!isOwner || savingOrg}>
              <Save className="h-3.5 w-3.5" />
              {savingOrg ? "Saving..." : "Save Profile"}
            </CfButton>
          </div>
        </form>

        {user && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[var(--border-100)] pt-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-[var(--fg-300)]">Your email</span>
              <span className="font-mono text-[var(--fg-100)]">{user.email}</span>
              <CfStatusBadge tone={user.emailVerified ? "success" : "warning"} dot>
                {user.emailVerified ? "Verified" : "Unverified"}
              </CfStatusBadge>
            </div>
            {!user.emailVerified && (
              <CfButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={sendingVerify}
                onClick={handleRequestVerifyEmail}
              >
                <MailCheck className="h-3.5 w-3.5" />
                {sendingVerify ? "Sending..." : "Verify email"}
              </CfButton>
            )}
          </div>
        )}
      </SectionPanel>

      {/* RBAC Team Manager */}
      <SectionPanel
        eyebrow="Access Control"
        title="RBAC Team Manager"
        description="Assign least-privilege roles across merchandisers, compliance officers, and read-only EU buyers."
        actions={
          isOwner ? (
            <CfButton size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Invite Member
            </CfButton>
          ) : (
            <CfStatusBadge tone="neutral">
              <Users className="h-3 w-3" />
              Owner-managed
            </CfStatusBadge>
          )
        }
        bodyClassName="p-0"
      >
        {loadingTeam ? (
          <div className="p-5 space-y-2.5">
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] text-xs font-medium text-[var(--fg-300)]">
                <tr>
                  <th className="px-5 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                {team.map((member) => (
                  <tr key={member.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-[var(--fg-200)]">{member.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <p className="font-mono text-[11px] text-[var(--fg-300)]">{member.email}</p>
                        <CfStatusBadge
                          tone={member.emailVerified ? "success" : "warning"}
                          dot
                          className="px-2 py-0 text-[10px]"
                        >
                          {member.emailVerified ? "Verified" : "Unverified"}
                        </CfStatusBadge>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--fg-100)]">{member.title}</td>
                    <td className="px-4 py-3">
                      {isOwner && member.id !== user?.id ? (
                        <select
                          disabled={updatingRoleId === member.id}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                          className="rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-1 font-mono text-[11px] uppercase text-[var(--fg-100)] outline-none focus:border-[var(--accent-100)]"
                        >
                          <option value="owner">owner</option>
                          <option value="admin">admin</option>
                          <option value="member">member</option>
                          <option value="auditor">auditor</option>
                        </select>
                      ) : (
                        <CfStatusBadge tone={roleTone(member.role)} className="uppercase">
                          {member.role}
                        </CfStatusBadge>
                      )}
                    </td>
                    <td className="px-5 py-3 font-mono text-[var(--fg-300)] text-right tabular-nums whitespace-nowrap">
                      {formatDate(member.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionPanel>

      {/* Data Export & Danger Zone */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <SectionPanel
          eyebrow="Data Portability"
          title="Export Workspace Data"
          description="Download a full tenant-scoped JSON backup including styles, suppliers, certificates, passports, invoices, and audit logs."
        >
          <CfButton
            variant="secondary"
            size="sm"
            disabled={!isOwner && user?.role !== "admin"}
            onClick={handleExport}
          >
            <Download className="h-3.5 w-3.5" />
            Export Workspace Data (JSON)
          </CfButton>
        </SectionPanel>

        <SectionPanel
          className="border-[var(--status-red)]/40"
          eyebrow="Danger Zone"
          title="Soft-Delete Workspace"
          description="Marks this tenant and its active sessions as archived (soft-deleted). Demo seed owner protection applies."
        >
          <CfButton
            variant="secondary"
            size="sm"
            disabled={!isOwner}
            onClick={() => setDeleteOpen(true)}
            className="border-[var(--status-red)]/45 text-[var(--status-red)] hover:bg-[var(--status-red)]/10 hover:text-[var(--status-red)] hover:border-[var(--status-red)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Workspace
          </CfButton>
        </SectionPanel>
      </div>

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        eyebrow="RBAC Invite"
        title="Invite Team Member"
        description="Provision access inside this organization with scoped permissions."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <FieldLabel htmlFor="inv-name">Full Name</FieldLabel>
            <input
              id="inv-name"
              required
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              placeholder="Nusrat Jahan"
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="inv-email">Work Email</FieldLabel>
            <input
              id="inv-email"
              type="email"
              required
              value={invEmail}
              onChange={(e) => setInvEmail(e.target.value)}
              placeholder="nusrat@apexknitwear.bd"
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="inv-title">Job Title</FieldLabel>
              <input
                id="inv-title"
                required
                value={invTitle}
                onChange={(e) => setInvTitle(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="inv-role">Role</FieldLabel>
              <select
                id="inv-role"
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as UserRole)}
                className={selectClassName}
              >
                <option value="admin">Admin (Merchandiser)</option>
                <option value="member">Member (Operator)</option>
                <option value="auditor">Auditor (Read-Only Buyer)</option>
                <option value="owner">Owner</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-dashed border-[var(--border-100)]">
            <CfButton type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </CfButton>
            <CfButton type="submit" disabled={inviting}>
              {inviting ? "Sending invite..." : "Add Member"}
            </CfButton>
          </div>
        </form>
      </Modal>

      {/* Soft Delete Confirmation Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setConfirmText("");
        }}
        eyebrow="Irreversible Action"
        title="Confirm Workspace Soft-Delete"
        description="Type DELETE below to archive this tenant organization and invalidate active sessions."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-sm border border-[var(--status-red)]/40 bg-[var(--status-red)]/10 p-3 text-xs text-[var(--fg-100)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-red)] mt-0.5" />
            <p>
              Export a JSON backup first if you want to retain certificates, passport proofs, or
              audit trails offline.
            </p>
          </div>
          <div>
            <FieldLabel htmlFor="del-confirm">Type DELETE to confirm</FieldLabel>
            <input
              id="del-confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className={`${inputClassName} font-mono`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-dashed border-[var(--border-100)]">
            <CfButton type="button" variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </CfButton>
            <CfButton
              type="button"
              disabled={confirmText !== "DELETE" || deleting}
              onClick={handleDeleteWorkspace}
              className="bg-[var(--status-red)] hover:bg-[var(--status-red)]/90 text-[#fffbf5]"
            >
              {deleting ? "Deleting..." : "Confirm Soft-Delete"}
            </CfButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
