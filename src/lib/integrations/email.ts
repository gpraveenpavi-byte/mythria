import { Resend } from "resend";
import { getServerEnv } from "@/lib/env";

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; provider: string }> {
  const env = getServerEnv();

  if (env.EMAIL_PROVIDER !== "resend" || !env.RESEND_API_KEY) {
    console.info(`[Email Dev Fallback] To: ${params.to} | Subject: ${params.subject}`);
    return { sent: true, provider: "console" };
  }

  try {
    const resend = new Resend(env.RESEND_API_KEY);
    await resend.emails.send({
      from: env.EMAIL_FROM,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    return { sent: true, provider: "resend" };
  } catch (err) {
    console.error("Email dispatch failed:", err);
    return { sent: false, provider: "resend" };
  }
}

export function buildOrderConfirmationEmailHtml(params: {
  customerName: string;
  orderNumber: string;
  totalFormatted: string;
  orderUrl: string;
}) {
  return `
    <div style="font-family: Georgia, serif; background: #FAF8F5; padding: 32px; color: #141413;">
      <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5DDD0; padding: 32px;">
        <p style="letter-spacing: 6px; font-size: 13px; color: #B8863B; margin: 0 0 12px;">MYTHRIA</p>
        <h1 style="font-size: 26px; font-weight: 400; margin: 0 0 16px;">Thank you for your order, ${params.customerName}.</h1>
        <p style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #4A4640;">
          Your order <strong>${params.orderNumber}</strong> totaling <strong>${params.totalFormatted}</strong> has been confirmed and is being packed by our team.
        </p>
        <div style="margin: 28px 0;">
          <a href="${params.orderUrl}" style="display: inline-block; background: #141413; color: #FAF8F5; text-decoration: none; font-family: sans-serif; font-size: 13px; letter-spacing: 1.5px; padding: 14px 26px;">
            TRACK ORDER &amp; VIEW INVOICE
          </a>
        </div>
        <p style="font-family: sans-serif; font-size: 12px; color: #6F6A63; border-top: 1px solid #E5DDD0; padding-top: 16px;">
          MYTHRIA Modern Indian Clothing · concierge@mythria.in
        </p>
      </div>
    </div>
  `;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildCampaignEmailHtml(params: {
  subject: string;
  headline: string;
  bodyText: string;
  creativeImageUrl?: string | null;
  couponCode?: string | null;
  ctaLabel?: string;
  ctaUrl: string;
  storeName?: string;
}) {
  const brand = escapeHtml(params.storeName || "MYTHRIA");
  const safeBody = escapeHtml(params.bodyText).replace(/\n/g, "<br/>");
  return `
    <div style="font-family: Georgia, serif; background: #FAF8F5; padding: 28px 16px; color: #141413;">
      <div style="max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5DDD0;">
        <div style="padding: 24px 32px; border-bottom: 1px solid #EFEAE2; text-align: center;">
          <p style="letter-spacing: 6px; font-size: 14px; color: #B8863B; margin: 0;">${brand}</p>
        </div>
        ${
          params.creativeImageUrl
            ? `<img src="${escapeHtml(params.creativeImageUrl)}" alt="${escapeHtml(params.headline)}" style="width: 100%; max-height: 320px; object-fit: cover; display: block;" />`
            : ""
        }
        <div style="padding: 32px;">
          <h1 style="font-size: 26px; font-weight: 400; line-height: 1.25; margin: 0 0 16px;">${escapeHtml(params.headline)}</h1>
          <p style="font-family: sans-serif; font-size: 15px; line-height: 1.65; color: #4A4640; margin: 0 0 24px;">
            ${safeBody}
          </p>
          ${
            params.couponCode
              ? `<div style="background: #FAF8F5; border: 1px dashed #B8863B; padding: 14px 20px; text-align: center; margin-bottom: 24px;">
                   <p style="font-family: sans-serif; font-size: 11px; letter-spacing: 2px; color: #6F6A63; margin: 0 0 4px;">EXCLUSIVE OFFER CODE</p>
                   <p style="font-family: monospace; font-size: 20px; font-weight: 700; letter-spacing: 3px; color: #141413; margin: 0;">${escapeHtml(params.couponCode)}</p>
                 </div>`
              : ""
          }
          <div style="text-align: center; margin: 28px 0 8px;">
            <a href="${escapeHtml(params.ctaUrl)}" style="display: inline-block; background: #141413; color: #FAF8F5; text-decoration: none; font-family: sans-serif; font-size: 12px; font-weight: 600; letter-spacing: 2px; padding: 14px 30px; text-transform: uppercase;">
              ${escapeHtml(params.ctaLabel || "Shop Collection")}
            </a>
          </div>
        </div>
        <div style="padding: 18px 32px; background: #FAF8F5; border-top: 1px solid #EFEAE2; text-align: center;">
          <p style="font-family: sans-serif; font-size: 11px; color: #6F6A63; margin: 0;">
            ${brand} Modern Indian Clothing · Sent to customers &amp; subscribers.
          </p>
        </div>
      </div>
    </div>
  `;
}
