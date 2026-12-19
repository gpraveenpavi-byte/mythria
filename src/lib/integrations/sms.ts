import { getServerEnv } from "@/lib/env";

export async function sendPromotionalSms(params: {
  toPhone: string;
  message: string;
  dltTemplateId?: string | null;
}): Promise<{ delivered: boolean; provider: string }> {
  const env = getServerEnv();
  const cleanPhone = params.toPhone.replace(/^\+/, "");

  if (env.SMS_PROVIDER === "msg91" && env.MSG91_AUTH_KEY) {
    try {
      const res = await fetch("https://api.msg91.com/api/v2/sendsms", {
        method: "POST",
        headers: {
          authkey: env.MSG91_AUTH_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: env.MSG91_SENDER_ID || "MYTHRA",
          route: "4",
          country: "91",
          DLT_TE_ID: params.dltTemplateId || undefined,
          sms: [
            {
              message: params.message,
              to: [cleanPhone.replace(/^91/, "")],
            },
          ],
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        console.error("MSG91 SMS error:", err);
        return { delivered: false, provider: "msg91" };
      }
      return { delivered: true, provider: "msg91" };
    } catch (err) {
      console.error("MSG91 request failed:", err);
      return { delivered: false, provider: "msg91" };
    }
  }

  console.info(
    `[SMS Dev Fallback] To: +${cleanPhone}${params.dltTemplateId ? ` | DLT: ${params.dltTemplateId}` : ""} | Msg: ${params.message}`
  );
  return { delivered: true, provider: "console" };
}
