import { isValidPaymentId } from "./ids";
import { parseAmountPence } from "./months";

export interface KofiPayment {
  verificationToken: string;
  id: string;
  type: string;
  fromName: string;
  message: string;
  amount: string;
  amountPence: number;
  email: string;
  currency: string;
  timestamp: string;
  isSubscriptionPayment: boolean;
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

interface KofiPayloadFields {
  verification_token?: unknown;
  amount?: unknown;
  currency?: unknown;
  kofi_transaction_id?: unknown;
  message_id?: unknown;
  type?: unknown;
  from_name?: unknown;
  message?: unknown;
  email?: unknown;
  timestamp?: unknown;
  is_subscription_payment?: unknown;
}

export const parseKofiPayload = (body: string): KofiPayment | null => {
  const data = new URLSearchParams(body).get("data");
  if (data === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const record = parsed as KofiPayloadFields;

  const verificationToken = text(record.verification_token);
  const amount = text(record.amount);
  const currency = text(record.currency);
  const transactionId = text(record.kofi_transaction_id);
  const messageId = text(record.message_id);
  const id =
    transactionId && messageId ? `${transactionId}-${messageId}` : transactionId || messageId;
  if (!verificationToken || !amount || !currency || !id) return null;
  if (!isValidPaymentId(id)) return null;

  const amountPence = parseAmountPence(amount);
  if (amountPence === null) return null;

  return {
    verificationToken,
    id,
    type: text(record.type) ?? "",
    fromName: text(record.from_name) ?? "",
    message: text(record.message) ?? "",
    amount,
    amountPence,
    email: text(record.email) ?? "",
    currency,
    timestamp: text(record.timestamp) ?? "",
    isSubscriptionPayment: record.is_subscription_payment === true,
  };
};
