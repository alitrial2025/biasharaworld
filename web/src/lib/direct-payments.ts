export type DirectPaymentMethod =
  | { type: "mpesa_till"; recipient: string; number: string }
  | { type: "mpesa_paybill"; recipient: string; number: string; account: string }
  | { type: "bank_transfer"; recipient: string; number: string; bank: string };

export const directPaymentRecordMethods = ["Cash", "M-Pesa", "Bank transfer"] as const;
export type DirectPaymentRecordMethod = (typeof directPaymentRecordMethods)[number];

export const directPaymentReference = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{1,79}$/;

export function normalizeDirectPaymentReference(reference: string) {
  return reference.trim().replace(/ +/g, " ").toUpperCase();
}
