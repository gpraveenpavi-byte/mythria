import crypto from "crypto";
import Razorpay from "razorpay";
import { getServerEnv } from "@/lib/env";

export function isRazorpayConfigured(): boolean {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const keySecret = getServerEnv().RAZORPAY_KEY_SECRET;
  return Boolean(keyId && keySecret && !keyId.includes("xxxxxxxx"));
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; simulated: boolean }> {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const keySecret = getServerEnv().RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    // Safe development simulation mode when Razorpay keys are not yet provisioned
    return {
      id: `order_sim_${crypto.randomBytes(8).toString("hex")}`,
      amount: params.amountPaise,
      currency: "INR",
      simulated: true,
    };
  }

  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const order = await client.orders.create({
    amount: params.amountPaise,
    currency: "INR",
    receipt: params.receipt,
    notes: params.notes,
  });

  return {
    id: order.id,
    amount: Number(order.amount),
    currency: order.currency,
    simulated: false,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = getServerEnv().RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    // Only allow simulated verification in non-production dev when Razorpay keys are unset
    return (
      process.env.NODE_ENV !== "production" &&
      params.razorpayOrderId.startsWith("order_sim_") &&
      params.razorpaySignature === "SIMULATED_SIGNATURE"
    );
  }

  const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto.createHmac("sha256", keySecret).update(body).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(params.razorpaySignature, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const webhookSecret = getServerEnv().RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureHeader, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
