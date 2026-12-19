import { getServerEnv } from "@/lib/env";

interface WhatsAppTemplateParams {
  toPhone: string; // +91XXXXXXXXXX
  templateName: string;
  bodyVariables: string[];
}

export async function sendWhatsAppTemplate(
  params: WhatsAppTemplateParams
): Promise<{ delivered: boolean; provider: string }> {
  const env = getServerEnv();
  const cleanPhone = params.toPhone.replace(/^\+/, "");

  if (
    env.WHATSAPP_PROVIDER !== "meta_cloud" ||
    !env.WHATSAPP_PHONE_NUMBER_ID ||
    !env.WHATSAPP_ACCESS_TOKEN
  ) {
    console.info(
      `[WhatsApp Dev Fallback] To: +${cleanPhone} | Template: ${params.templateName} | Vars: ${JSON.stringify(
        params.bodyVariables
      )}`
    );
    return { delivered: true, provider: "console" };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: cleanPhone,
      type: "template",
      template: {
        name: params.templateName,
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: params.bodyVariables.map((text) => ({ type: "text", text })),
          },
        ],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("WhatsApp Cloud API error:", errText);
    return { delivered: false, provider: "meta_cloud" };
  }

  return { delivered: true, provider: "meta_cloud" };
}

export async function sendOtpWhatsApp(phone: string, otp: string) {
  return sendWhatsAppTemplate({
    toPhone: phone,
    templateName: "mythria_login_otp",
    bodyVariables: [otp],
  });
}

export async function sendOrderConfirmedWhatsApp(
  phone: string,
  customerName: string,
  orderNumber: string,
  amountFormatted: string
) {
  return sendWhatsAppTemplate({
    toPhone: phone,
    templateName: "mythria_order_confirmed",
    bodyVariables: [customerName, orderNumber, amountFormatted],
  });
}

export async function sendOrderShippedWhatsApp(
  phone: string,
  orderNumber: string,
  courierName: string,
  trackingNumber: string
) {
  return sendWhatsAppTemplate({
    toPhone: phone,
    templateName: "mythria_order_shipped",
    bodyVariables: [orderNumber, courierName, trackingNumber],
  });
}

export async function sendWhatsAppBroadcast(params: {
  toPhone: string;
  templateName?: string | null;
  message: string;
  ctaUrl?: string | null;
  couponCode?: string | null;
}): Promise<{ delivered: boolean; provider: string }> {
  const env = getServerEnv();
  const cleanPhone = params.toPhone.replace(/^\+/, "");

  if (
    env.WHATSAPP_PROVIDER !== "meta_cloud" ||
    !env.WHATSAPP_PHONE_NUMBER_ID ||
    !env.WHATSAPP_ACCESS_TOKEN
  ) {
    console.info(
      `[WhatsApp Broadcast Dev Fallback] To: +${cleanPhone} | Template: ${params.templateName || "promo_broadcast"} | Msg: ${params.message}`
    );
    return { delivered: true, provider: "console" };
  }

  if (params.templateName?.trim()) {
    return sendWhatsAppTemplate({
      toPhone: params.toPhone,
      templateName: params.templateName.trim(),
      bodyVariables: [
        params.message,
        ...(params.couponCode ? [params.couponCode] : []),
        ...(params.ctaUrl ? [params.ctaUrl] : []),
      ],
    });
  }

  const endpoint = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: cleanPhone,
      type: "text",
      text: {
        preview_url: true,
        body: params.ctaUrl ? `${params.message}\n\nShop now: ${params.ctaUrl}` : params.message,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("WhatsApp broadcast error:", errText);
    return { delivered: false, provider: "meta_cloud" };
  }

  return { delivered: true, provider: "meta_cloud" };
}
