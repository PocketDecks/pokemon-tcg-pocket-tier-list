import {
  ENTITLEMENT_COLLECTION,
  entitlementStatus,
  isSafeUid,
} from "../../../scripts/entitlement-contract.mjs";
import type { ExistingEntitlement } from "./decision";
import type { DocumentFields, DocumentWrite, FieldValue } from "./firestore";
import { isDate } from "./values";

export { entitlementStatus, isSafeUid };

interface EntitlementFields {
  [key: string]: FieldValue;
  premium: boolean;
  source: string;
  expiresAt: Date;
  updatedAt: Date;
}

const EXPIRED_MS = 0;

const expiryOf = (value: unknown): number | null => {
  if (value === undefined || value === null) return null;
  if (isDate(value) && !Number.isNaN(value.getTime())) return value.getTime();
  return EXPIRED_MS;
};

export const toEntitlement = (
  document: DocumentFields | null,
): ExistingEntitlement | null => {
  if (!document) return null;
  return { premium: document.premium === true, expiresAtMs: expiryOf(document.expiresAt) };
};

export const entitlementPath = (uid: string): string => `${ENTITLEMENT_COLLECTION}/${uid}`;

/**
 * The one write both grant paths use. It merges, so any field it does not set
 * is left as it is.
 */
export const entitlementWrite = (
  uid: string,
  expiresAt: Date,
  source: string,
  now: Date,
  email: string | null = null,
): DocumentWrite => {
  const fields: EntitlementFields = { premium: true, source, expiresAt, updatedAt: now };
  if (email) fields.email = email;
  return { kind: "merge", path: entitlementPath(uid), fields };
};
