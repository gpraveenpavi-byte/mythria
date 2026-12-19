import { getServerEnv } from "@/lib/env";

export interface ServiceabilityResult {
  serviceable: boolean;
  pincode: string;
  cityHint: string;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  estimatedDeliveryDate: string;
  codAvailable: boolean;
  courierName: string;
}

export interface CreateShipmentResult {
  provider: string;
  shiprocketOrderId?: string;
  courierName: string;
  trackingNumber: string;
  trackingUrl: string;
  estimatedDeliveryAt: Date;
}

let cachedShiprocketToken: { token: string; expiresAt: number } | null = null;

async function getShiprocketToken(): Promise<string | null> {
  const env = getServerEnv();
  if (env.SHIPPING_PROVIDER !== "shiprocket" || !env.SHIPROCKET_EMAIL || !env.SHIPROCKET_PASSWORD) {
    return null;
  }
  if (cachedShiprocketToken && cachedShiprocketToken.expiresAt > Date.now()) {
    return cachedShiprocketToken.token;
  }

  const res = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: env.SHIPROCKET_EMAIL,
      password: env.SHIPROCKET_PASSWORD,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { token?: string };
  if (!data.token) return null;

  cachedShiprocketToken = {
    token: data.token,
    expiresAt: Date.now() + 8 * 24 * 60 * 60 * 1000, // ~8 days
  };
  return data.token;
}

function inferZoneDays(pincode: string): { min: number; max: number; cityHint: string } {
  const prefix = pincode.slice(0, 1);
  if (prefix === "6") return { min: 2, max: 3, cityHint: "South India Metro / Tamil Nadu" };
  if (prefix === "5") return { min: 2, max: 4, cityHint: "Bengaluru / Hyderabad / AP" };
  if (prefix === "4") return { min: 3, max: 5, cityHint: "Mumbai / Pune / West India" };
  if (prefix === "1" || prefix === "2") return { min: 3, max: 5, cityHint: "Delhi NCR / North India" };
  if (prefix === "7" || prefix === "3") return { min: 4, max: 6, cityHint: "East / Gujarat / Rajasthan" };
  return { min: 5, max: 7, cityHint: "Pan-India Express" };
}

export async function checkPincodeServiceability(pincode: string): Promise<ServiceabilityResult> {
  const cleanPin = pincode.replace(/\D/g, "");
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    throw new Error("Please enter a valid 6-digit Indian PIN code.");
  }

  const env = getServerEnv();
  const token = await getShiprocketToken();

  if (token) {
    try {
      const url = new URL("https://apiv2.shiprocket.in/v1/external/courier/serviceability/");
      url.searchParams.set("pickup_postcode", env.SHIPROCKET_PICKUP_PINCODE);
      url.searchParams.set("delivery_postcode", cleanPin);
      url.searchParams.set("weight", "0.6");
      url.searchParams.set("cod", "1");

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: {
            available_courier_companies?: Array<{
              courier_name: string;
              estimated_delivery_days: string;
              cod: number;
            }>;
          };
        };
        const couriers = json.data?.available_courier_companies || [];
        if (couriers.length > 0) {
          const best = couriers[0];
          const days = Math.max(2, parseInt(best.estimated_delivery_days || "4", 10) || 4);
          const eta = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
          return {
            serviceable: true,
            pincode: cleanPin,
            cityHint: `PIN ${cleanPin}`,
            estimatedDaysMin: Math.max(1, days - 1),
            estimatedDaysMax: days,
            estimatedDeliveryDate: eta.toLocaleDateString("en-IN", {
              weekday: "short",
              day: "numeric",
              month: "short",
            }),
            codAvailable: couriers.some((c) => c.cod === 1),
            courierName: best.courier_name,
          };
        }
      }
    } catch (err) {
      console.warn("Shiprocket serviceability fallback triggered:", err);
    }
  }

  const zone = inferZoneDays(cleanPin);
  const eta = new Date(Date.now() + zone.max * 24 * 60 * 60 * 1000);
  return {
    serviceable: true,
    pincode: cleanPin,
    cityHint: zone.cityHint,
    estimatedDaysMin: zone.min,
    estimatedDaysMax: zone.max,
    estimatedDeliveryDate: eta.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }),
    codAvailable: true,
    courierName: "BlueDart / Delhivery Express",
  };
}

export async function createShipmentDispatch(params: {
  orderNumber: string;
  customerName: string;
  phone: string;
  email: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: Array<{ name: string; sku: string; units: number; sellingPriceRupees: number }>;
  subtotalRupees: number;
  paymentMethod: "RAZORPAY" | "COD";
}): Promise<CreateShipmentResult> {
  const env = getServerEnv();
  const token = await getShiprocketToken();

  if (token) {
    try {
      const res = await fetch("https://apiv2.shiprocket.in/v1/external/orders/create/adhoc", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: params.orderNumber,
          order_date: new Date().toISOString().slice(0, 16).replace("T", " "),
          pickup_location: env.SHIPROCKET_PICKUP_LOCATION,
          billing_customer_name: params.customerName,
          billing_last_name: "",
          billing_address: params.shippingAddress.line1,
          billing_address_2: params.shippingAddress.line2 || "",
          billing_city: params.shippingAddress.city,
          billing_pincode: params.shippingAddress.pincode,
          billing_state: params.shippingAddress.state,
          billing_country: "India",
          billing_email: params.email || "orders@mythria.in",
          billing_phone: params.phone.replace(/\D/g, "").slice(-10),
          shipping_is_billing: true,
          order_items: params.items.map((i) => ({
            name: i.name,
            sku: i.sku,
            units: i.units,
            selling_price: i.sellingPriceRupees,
          })),
          payment_method: params.paymentMethod === "COD" ? "COD" : "Prepaid",
          sub_total: params.subtotalRupees,
          length: 34,
          breadth: 26,
          height: 6,
          weight: 0.6,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          order_id?: number;
          awb_code?: string;
          courier_name?: string;
        };
        const awb = data.awb_code || `SR-${params.orderNumber}`;
        return {
          provider: "shiprocket",
          shiprocketOrderId: data.order_id ? String(data.order_id) : undefined,
          courierName: data.courier_name || "Shiprocket Courier",
          trackingNumber: awb,
          trackingUrl: `https://shiprocket.co/tracking/${awb}`,
          estimatedDeliveryAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
        };
      }
    } catch (err) {
      console.error("Shiprocket dispatch error:", err);
    }
  }

  const awb = `MYT${Date.now().toString().slice(-8)}IN`;
  return {
    provider: "mock",
    courierName: "Delhivery Air Express",
    trackingNumber: awb,
    trackingUrl: `https://www.delhivery.com/track/package/${awb}`,
    estimatedDeliveryAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
  };
}
