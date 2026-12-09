import type { Timestamp } from "firebase-admin/firestore";

export type DocumentValue =
  | string
  | number
  | boolean
  | Date
  | Timestamp
  | null
  | { [key: string]: DocumentValue };
