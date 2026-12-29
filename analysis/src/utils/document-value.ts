import type { Timestamp } from "firebase-admin/firestore";

export type DocumentValue =
  | string
  | number
  | boolean
  | Date
  | Timestamp
  | null
  | { [key: string]: DocumentValue };

export const isDocumentValue = (value: unknown): value is DocumentValue => {
  if (value === null) return true;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return true;
  if (Object.prototype.toString.call(value) === "[object Date]") return true;
  if (typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  if ("toMillis" in value && typeof value.toMillis === "function") return true;
  return Object.values(value).every(isDocumentValue);
};

export const isDocumentMap = (value: unknown): value is Record<string, DocumentValue> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  isDocumentValue(value);
