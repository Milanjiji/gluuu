import { Resend } from "resend";
import { getAppName } from "./auth/constants";
import { escapeHtml } from "./accounting/team-invites-math";

interface SendMailParams {
  to: string;
  subject: string;
  heading: string;
  bodyText: string;
  ctaLabel?: string;
  ctaUrl?: string;
  expiryText?: string;
}

async function sendMail(params: SendMailParams): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim() || "Gluuu <no-reply@gluuu.local>";
  const appName = getAppName();

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY environment variable is required in production");
    }
    console.log(
      `\n[${appName} Mail (dev fallback)]\nTo: ${params.to}\nSubject: ${params.subject}\n${params.bodyText}` +
        (params.ctaUrl ? `\nLink: ${params.ctaUrl}` : "") +
        (params.expiryText ? `\n${params.expiryText}` : "") +
        "\n"
    );
    return;
  }

  const resend = new Resend(apiKey);
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #28282E;">
      <p style="font-size: 14px; font-weight: 700; color: #6B5B7B; margin: 0 0 16px;">${appName}</p>
      <h2 style="font-size: 18px; margin: 0 0 12px;">${params.heading}</h2>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 20px;">${params.bodyText}</p>
      ${
        params.ctaUrl && params.ctaLabel
          ? `<p style="margin: 0 0 20px;">
              <a href="${params.ctaUrl}" style="display: inline-block; background: #F2C14E; color: #28282E; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 2px;">${params.ctaLabel}</a>
            </p>
            <p style="font-size: 12px; color: #555; word-break: break-all; margin: 0 0 12px;">
              Or copy this link: ${params.ctaUrl}
            </p>`
          : ""
      }
      ${
        params.expiryText
          ? `<p style="font-size: 12px; color: #666; margin: 0;">${params.expiryText}</p>`
          : ""
      }
    </div>
  `.trim();

  const text = [
    appName,
    "",
    params.heading,
    params.bodyText,
    params.ctaUrl ? `\n${params.ctaLabel || "Link"}: ${params.ctaUrl}` : "",
    params.expiryText ? `\n${params.expiryText}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await resend.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    html,
    text,
  });

  if (result.error) {
    throw new Error(`Failed to send email: ${result.error.message}`);
  }
}

export async function sendVerificationEmail(to: string, verifyUrl: string): Promise<void> {
  const appName = getAppName();
  await sendMail({
    to,
    subject: `Confirm your ${appName} email`,
    heading: "Confirm your email address",
    bodyText: `Click the button below to confirm your email address for ${appName}.`,
    ctaLabel: "Confirm email",
    ctaUrl: verifyUrl,
    expiryText: "This link expires in 24 hours.",
  });
}

export async function sendExistingAccountNoticeEmail(to: string, loginUrl: string): Promise<void> {
  const appName = getAppName();
  await sendMail({
    to,
    subject: `Sign-up attempt on ${appName}`,
    heading: "Someone tried to sign up with your email",
    bodyText: `An account already exists for this email on ${appName}. If this was you, sign in or reset your password instead.`,
    ctaLabel: "Go to sign in",
    ctaUrl: loginUrl,
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  const appName = getAppName();
  await sendMail({
    to,
    subject: `Reset your ${appName} password`,
    heading: "Reset your password",
    bodyText: `Click the button below to choose a new password for ${appName}.`,
    ctaLabel: "Reset password",
    ctaUrl: resetUrl,
    expiryText: "This link expires in 1 hour.",
  });
}

export interface SendTeamInviteEmailParams {
  to: string;
  ownerName: string;
  businessName: string;
  role: "accountant" | "staff" | "cashier";
  acceptUrl: string;
  expiresAt: Date;
}

export async function sendTeamInviteEmail(params: SendTeamInviteEmailParams): Promise<void> {
  const appName = getAppName();
  const roleDesc =
    params.role === "accountant"
      ? "As an Accountant, you can view, create, and edit accounting records."
      : params.role === "cashier"
      ? "As a Cashier, you can use counter billing (/billing) without accessing accounting reports."
      : "As Staff, you have read-only access to view accounting records.";
  const expiryStr = params.expiresAt.toISOString().slice(0, 10);

  const safeOwner = escapeHtml(params.ownerName);
  const safeBiz = escapeHtml(params.businessName);
  const safeApp = escapeHtml(appName);
  const safeUrl = escapeHtml(params.acceptUrl);
  const safeRoleDesc = escapeHtml(roleDesc);
  const safeExpiry = escapeHtml(expiryStr);

  const subject = `${params.ownerName} invited you to ${params.businessName} on ${appName}`;
  const text = [
    `${params.ownerName} invited you to join ${params.businessName} on ${appName}.`,
    roleDesc,
    "",
    `Accept invitation: ${params.acceptUrl}`,
    `This invitation expires on ${expiryStr}.`,
    "If you weren't expecting this, ignore this email.",
  ].join("\n");

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY environment variable is required in production");
    }
    console.log(`\n[${appName} Mail (dev fallback)]\nTo: ${params.to}\nSubject: ${subject}\n${text}\n`);
    return;
  }

  const from = process.env.MAIL_FROM?.trim() || "Gluuu <no-reply@gluuu.local>";
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #28282E;">
      <p style="font-size: 14px; font-weight: 700; color: #6B5B7B; margin: 0 0 16px;">${safeApp}</p>
      <h2 style="font-size: 18px; margin: 0 0 12px;">You're invited to ${safeBiz}</h2>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 12px;">
        <strong>${safeOwner}</strong> invited you to join <strong>${safeBiz}</strong> on ${safeApp}.
      </p>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 20px;">${safeRoleDesc}</p>
      <p style="margin: 0 0 20px;">
        <a href="${safeUrl}" style="display: inline-block; background: #F2C14E; color: #28282E; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 2px;">Accept invitation</a>
      </p>
      <p style="font-size: 12px; color: #555; word-break: break-all; margin: 0 0 12px;">
        Or copy this link: ${safeUrl}
      </p>
      <p style="font-size: 12px; color: #666; margin: 0 0 8px;">Expires on ${safeExpiry}.</p>
      <p style="font-size: 12px; color: #666; margin: 0;">If you weren't expecting this, ignore this email.</p>
    </div>
  `.trim();

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from,
    to: params.to,
    subject,
    html,
    text,
  });
  if (result.error) {
    throw new Error(`Failed to send email: ${result.error.message}`);
  }
}
