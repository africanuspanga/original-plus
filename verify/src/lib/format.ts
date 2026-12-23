/** Shared by the label, the form and the SMS, so a code always looks the same. */

export const CODE_LENGTH = 10;
export const MAX_CODE_LENGTH = 14;
export const MAX_PLACE = 160;

/** 4827193652 -> 4827 1936 52 */
export const groupDigits = (code: string) => code.replace(/(\d{4})(?=\d)/g, "$1 ");

export const digitsOnly = (raw: unknown) => String(raw ?? "").replace(/\D/g, "");

/** 0712..., +255712..., 255712... and 712... are all the same person. */
export function normalizePhone(raw: string): string {
  let d = digitsOnly(raw);
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `255${d.slice(1)}`;
  else if (d.length === 9) d = `255${d}`;
  return d;
}

export const isTzMobile = (raw: string) => /^255[67]\d{8}$/.test(normalizePhone(raw));

const TZ = "Africa/Dar_es_Salaam";

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ,
  }).format(new Date(iso));

export const formatNumber = (n: number) => new Intl.NumberFormat("en-US").format(n);

export const REGIONS = [
  "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi", "Kigoma", "Kilimanjaro",
  "Lindi", "Manyara", "Mara", "Mbeya", "Morogoro", "Mtwara", "Mwanza", "Njombe", "Pemba", "Pwani", "Rukwa",
  "Ruvuma", "Shinyanga", "Simiyu", "Singida", "Songwe", "Tabora", "Tanga", "Unguja",
] as const;
