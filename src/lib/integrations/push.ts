import { getServerEnv } from "@/lib/env";

export async function sendPushNotificationToDevice(params: {
  token: string;
  platform: string;
  title: string;
  body: string;
  imageUrl?: string | null;
  ctaUrl?: string | null;
}): Promise<{ delivered: boolean; provider: string }> {
  const env = getServerEnv();

  // Expo Push API works directly for React Native / Expo apps without extra server secrets
  if (params.platform === "EXPO" || params.token.startsWith("ExponentPushToken[")) {
    try {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          to: params.token,
          title: params.title,
          body: params.body,
          data: {
            ctaUrl: params.ctaUrl || "/shop",
            imageUrl: params.imageUrl || undefined,
          },
          sound: "default",
        }),
      });
      return { delivered: res.ok, provider: "expo" };
    } catch (err) {
      console.error("Expo push failed:", err);
      return { delivered: false, provider: "expo" };
    }
  }

  if (env.PUSH_PROVIDER === "fcm" && env.FCM_SERVER_KEY) {
    try {
      const res = await fetch("https://fcm.googleapis.com/fcm/send", {
        method: "POST",
        headers: {
          Authorization: `key=${env.FCM_SERVER_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: params.token,
          notification: {
            title: params.title,
            body: params.body,
            image: params.imageUrl || undefined,
          },
          data: {
            ctaUrl: params.ctaUrl || "/shop",
          },
        }),
      });
      return { delivered: res.ok, provider: "fcm" };
    } catch (err) {
      console.error("FCM push failed:", err);
      return { delivered: false, provider: "fcm" };
    }
  }

  console.info(
    `[Push Dev Fallback] Platform: ${params.platform} | Token: ${params.token.slice(0, 18)}... | Title: ${params.title}`
  );
  return { delivered: true, provider: "console" };
}
