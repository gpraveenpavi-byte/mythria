import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "staging", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  DATABASE_URL: z.string().default(""),
  AUTH_JWT_SECRET: z
    .string()
    .min(16)
    .default("dev-only-mythria-jwt-secret-replace-in-prod"),
  OTP_HMAC_SECRET: z
    .string()
    .min(16)
    .default("dev-only-mythria-otp-hmac-replace-in-prod"),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  MEDIA_PROVIDER: z.enum(["local", "cloudinary", "s3", "vercel-blob"]).default("local"),
  BLOB_READ_WRITE_TOKEN: z.string().optional().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  AWS_S3_BUCKET: z.string().optional().default(""),
  AWS_S3_REGION: z.string().optional().default("ap-south-1"),
  AWS_ACCESS_KEY_ID: z.string().optional().default(""),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(""),
  EMAIL_PROVIDER: z.enum(["console", "resend", "ses"]).default("console"),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().default("MYTHRIA <orders@mythria.in>"),
  WHATSAPP_PROVIDER: z.enum(["console", "meta_cloud"]).default("console"),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(""),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(""),
  SMS_PROVIDER: z.enum(["console", "msg91", "twilio"]).default("console"),
  MSG91_AUTH_KEY: z.string().optional().default(""),
  MSG91_SENDER_ID: z.string().default("MYTHRA"),
  PUSH_PROVIDER: z.enum(["console", "fcm", "expo"]).default("console"),
  FCM_SERVER_KEY: z.string().optional().default(""),
  SHIPPING_PROVIDER: z.enum(["mock", "shiprocket"]).default("mock"),
  SHIPROCKET_EMAIL: z.string().optional().default(""),
  SHIPROCKET_PASSWORD: z.string().optional().default(""),
  SHIPROCKET_PICKUP_LOCATION: z.string().default("Primary"),
  SHIPROCKET_PICKUP_PINCODE: z.string().default("600001"),
  SELLER_STATE: z.string().default("Tamil Nadu"),
  ALLOWED_ORIGINS: z.string().default("*"),
  API_CLIENT_KEYS: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.warn("Environment validation warning:", parsed.error.flatten().fieldErrors);
    cachedEnv = serverEnvSchema.parse({});
  } else {
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}
