/** Both numbers answer on WhatsApp. They are also printed on every label. */
export const SUPPORT = [
  { phone: "0743 908 538", whatsapp: "255743908538" },
  { phone: "0758 200 288", whatsapp: "255758200288" },
] as const;
export const whatsappLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export const SHOP_URL = "https://www.originalplus.co.tz";

/** Printed on every label. Never change it once labels are in the market. */
export const VERIFY_URL = process.env.NEXT_PUBLIC_VERIFY_URL ?? "https://verify.originalplus.co.tz";
export const VERIFY_HOST = VERIFY_URL.replace(/^https?:\/\//, "");
