import { randomUUID } from "crypto";

export type EmailProviderMode = "resend" | "local_outbox";

export interface EmailDispatchResult {
  sent: boolean;
  provider: EmailProviderMode;
  messageId?: string;
  toEmail: string;
  subject: string;
  template: string;
  htmlBody: string;
  textBody: string;
  previewUrl?: string;
  status: "sent" | "queued_local" | "failed";
  error?: string;
}

export function getEmailProviderMode(): EmailProviderMode {
  return process.env.RESEND_API_KEY?.trim() ? "resend" : "local_outbox";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHeaderControls(value: string): string {
  return value.replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim();
}

function sanitizeActionUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or non-HTTP(S) schemes such as javascript: or data:
  }
  return "#";
}

interface BrandedEmailSpec {
  template: string;
  toEmail: string;
  subject: string;
  eyebrow: string;
  heading: string;
  greeting: string;
  bodyParagraphs: string[];
  metadataRows: Array<{ label: string; value: string }>;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}

function buildBrandedEmail(spec: BrandedEmailSpec): {
  htmlBody: string;
  textBody: string;
  safeCtaUrl: string;
  cleanTo: string;
  cleanSubject: string;
} {
  const cleanTo = stripHeaderControls(spec.toEmail);
  const cleanSubject = stripHeaderControls(spec.subject);
  const safeCtaUrl = sanitizeActionUrl(spec.ctaUrl);

  const paragraphsHtml = spec.bodyParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#262626;">${escapeHtml(p)}</p>`
    )
    .join("");

  const metadataHtml = spec.metadataRows
    .map(
      (row, idx) => `<tr>
        <td style="padding:8px 12px;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#666360;${idx > 0 ? "border-top:1px solid #e5e2df;" : ""}font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;width:38%;vertical-align:top;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 12px;font-size:13px;color:#151414;font-weight:500;${idx > 0 ? "border-top:1px solid #e5e2df;" : ""}font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;word-break:break-word;vertical-align:top;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join("");

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(cleanSubject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f9f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#151414;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f9f7f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#fffbf5;border:1px solid #e5e2df;border-radius:4px;overflow:hidden;">
          <tr>
            <td style="background-color:#151414;padding:18px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:16px;font-weight:600;letter-spacing:-0.02em;color:#fffbf5;">TraceRail</td>
                  <td align="right" style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#f0e3de;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">Compliance Ledger</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 28px 28px;">
              <h1 style="margin:0 0 18px 0;font-size:22px;line-height:1.2;font-weight:500;letter-spacing:-0.025em;color:#151414;">${escapeHtml(spec.heading)}</h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#262626;">${escapeHtml(spec.greeting)}</p>
              ${paragraphsHtml}
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;background-color:#f9f7f6;border:1px solid #e5e2df;border-radius:4px;border-collapse:separate;border-spacing:0;">
                ${metadataHtml}
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 20px 0;">
                <tr>
                  <td align="center" style="border-radius:9999px;background-color:#ff5e1f;">
                    <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:500;color:#fffbf5;text-decoration:none;border-radius:9999px;line-height:1;">${escapeHtml(spec.ctaLabel)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#666360;">Or copy this link into your browser:</p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#151414;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;word-break:break-all;">${escapeHtml(safeCtaUrl)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #e5e2df;background-color:#f9f7f6;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#666360;">${escapeHtml(spec.footnote)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const metadataText = spec.metadataRows.map((row) => `${row.label}: ${row.value}`).join("\n");
  const textBody = [
    "TraceRail Compliance Ledger",
    "",
    spec.heading,
    "",
    spec.greeting,
    "",
    ...spec.bodyParagraphs,
    "",
    metadataText,
    "",
    `${spec.ctaLabel}: ${safeCtaUrl}`,
    "",
    spec.footnote,
  ].join("\n");

  return { htmlBody, textBody, safeCtaUrl, cleanTo, cleanSubject };
}

async function dispatchEmail(spec: BrandedEmailSpec): Promise<EmailDispatchResult> {
  const provider = getEmailProviderMode();
  const { htmlBody, textBody, safeCtaUrl, cleanTo, cleanSubject } = buildBrandedEmail(spec);

  if (provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
    const from =
      process.env.EMAIL_FROM?.trim() || "TraceRail Compliance <onboarding@resend.dev>";

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [cleanTo],
          subject: cleanSubject,
          html: htmlBody,
          text: textBody,
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };

      if (!response.ok) {
        const errMsg =
          payload.error?.message || payload.message || `Resend returned HTTP ${response.status}`;
        return {
          sent: false,
          provider: "resend",
          toEmail: cleanTo,
          subject: cleanSubject,
          template: spec.template,
          htmlBody,
          textBody,
          status: "failed",
          error: stripHeaderControls(errMsg).slice(0, 200),
        };
      }

      return {
        sent: true,
        provider: "resend",
        messageId: payload.id,
        toEmail: cleanTo,
        subject: cleanSubject,
        template: spec.template,
        htmlBody,
        textBody,
        status: "sent",
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Network error dispatching email";
      return {
        sent: false,
        provider: "resend",
        toEmail: cleanTo,
        subject: cleanSubject,
        template: spec.template,
        htmlBody,
        textBody,
        status: "failed",
        error: stripHeaderControls(errMsg).slice(0, 200),
      };
    }
  }

  const messageId = `local_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  console.info(
    `[TraceRail Email Outbox] queued template=${spec.template} to=${cleanTo} subject="${cleanSubject}"`
  );

  return {
    sent: true,
    provider: "local_outbox",
    messageId,
    toEmail: cleanTo,
    subject: cleanSubject,
    template: spec.template,
    htmlBody,
    textBody,
    previewUrl: safeCtaUrl === "#" ? undefined : safeCtaUrl,
    status: "queued_local",
  };
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  userName: string;
  resetUrl: string;
  expiresInMinutes?: number;
}): Promise<EmailDispatchResult> {
  const expiresInMinutes = params.expiresInMinutes ?? 30;
  return dispatchEmail({
    template: "password_reset",
    toEmail: params.toEmail,
    subject: "Reset your TraceRail password",
    eyebrow: "Security Action",
    heading: "Password reset requested",
    greeting: `Hello ${params.userName},`,
    bodyParagraphs: [
      "We received a request to reset the password for your TraceRail compliance workspace account.",
      `Use the secure link below to choose a new password. This link expires in ${expiresInMinutes} minutes and can only be used once.`,
    ],
    metadataRows: [
      { label: "Account", value: params.toEmail },
      { label: "Validity", value: `${expiresInMinutes} minutes (single use)` },
    ],
    ctaLabel: "Reset Password",
    ctaUrl: params.resetUrl,
    footnote:
      "If you did not request a password reset, you can safely ignore this message — your existing password remains unchanged.",
  });
}

export async function sendTeamInviteEmail(params: {
  toEmail: string;
  userName: string;
  inviterName: string;
  orgName: string;
  role: string;
  activateUrl: string;
}): Promise<EmailDispatchResult> {
  return dispatchEmail({
    template: "team_invite",
    toEmail: params.toEmail,
    subject: `You are invited to join ${params.orgName} on TraceRail`,
    eyebrow: "Workspace Invitation",
    heading: `Join ${params.orgName}`,
    greeting: `Hello ${params.userName},`,
    bodyParagraphs: [
      `${params.inviterName} invited you to collaborate in the ${params.orgName} Digital Product Passport and supplier compliance workspace on TraceRail.`,
      "Activate your seat to review uploaded certificates, monitor utility telemetry, and audit shipment readiness.",
    ],
    metadataRows: [
      { label: "Organization", value: params.orgName },
      { label: "Assigned Role", value: params.role },
      { label: "Invited By", value: params.inviterName },
    ],
    ctaLabel: "Activate Account",
    ctaUrl: params.activateUrl,
    footnote:
      "This invitation was sent by your workspace administrator via TraceRail Compliance Ledger.",
  });
}

export async function sendEmailVerificationEmail(params: {
  toEmail: string;
  userName: string;
  orgName: string;
  verifyUrl: string;
}): Promise<EmailDispatchResult> {
  return dispatchEmail({
    template: "email_verification",
    toEmail: params.toEmail,
    subject: `Verify your email for ${params.orgName}`,
    eyebrow: "Account Verification",
    heading: "Confirm your work email",
    greeting: `Hello ${params.userName},`,
    bodyParagraphs: [
      `Confirm your email address to complete verification for your ${params.orgName} TraceRail account.`,
      "Verified email addresses receive critical certificate expiry alerts and audit-trail notifications.",
    ],
    metadataRows: [
      { label: "Workspace", value: params.orgName },
      { label: "Email", value: params.toEmail },
    ],
    ctaLabel: "Verify Email Address",
    ctaUrl: params.verifyUrl,
    footnote:
      "If you did not create or update a TraceRail account, no action is required.",
  });
}

export async function sendCertificateAlertEmail(params: {
  toEmail: string;
  orgName: string;
  supplierName: string;
  standard: string;
  certNumber: string;
  status: string;
  validUntil: string;
  dashboardUrl: string;
}): Promise<EmailDispatchResult> {
  return dispatchEmail({
    template: "certificate_alert",
    toEmail: params.toEmail,
    subject: `[${params.status.toUpperCase()}] ${params.standard} certificate alert — ${params.supplierName}`,
    eyebrow: "Compliance Alert",
    heading: `${params.standard} certificate status: ${params.status}`,
    greeting: `Compliance team at ${params.orgName},`,
    bodyParagraphs: [
      `A supplier compliance certificate tracked in ${params.orgName} requires review to keep upcoming EU ESPR export passports unblocked.`,
      "Open the TraceRail dashboard to verify the document details, request an updated certificate via WhatsApp portal, or review affected style orders.",
    ],
    metadataRows: [
      { label: "Supplier", value: params.supplierName },
      { label: "Standard", value: params.standard },
      { label: "Certificate No", value: params.certNumber },
      { label: "Status", value: params.status },
      { label: "Valid Until", value: params.validUntil },
    ],
    ctaLabel: "Review in TraceRail",
    ctaUrl: params.dashboardUrl,
    footnote:
      "Automated alert from TraceRail Compliance Ledger. Update alert preferences inside your workspace settings.",
  });
}
