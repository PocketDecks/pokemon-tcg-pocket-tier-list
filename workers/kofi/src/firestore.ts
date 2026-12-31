import { isSafeUid } from "./entitlement";
import { UpstreamError } from "./errors";
import { isDate } from "./values";

export type FieldValue = string | number | boolean | Date | null;

export interface FieldMap {
  [field: string]: FieldValue;
}

export const UNSUPPORTED_VALUE = Symbol("unsupported");

export type DecodedFieldValue = FieldValue | typeof UNSUPPORTED_VALUE;
export type DocumentFields = Record<string, DecodedFieldValue>;

interface RequestHeaders {
  [name: string]: string;
}

interface EncodedField {
  nullValue?: null;
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  timestampValue?: string;
}

interface FirestoreWrite {
  update?: { name: string; fields: Record<string, EncodedField> };
  currentDocument?: { exists: boolean };
  updateMask?: { fieldPaths: string[] };
  transform?: {
    document: string;
    fieldTransforms: { fieldPath: string; increment: { integerValue: string } }[];
  };
}

interface CommitPayload {
  writes: FirestoreWrite[];
  transaction?: string;
}

export type DocumentWrite =
  | { kind: "create"; path: string; fields: Record<string, FieldValue> }
  | { kind: "merge"; path: string; fields: Record<string, FieldValue> }
  | { kind: "increment"; path: string; increments: Record<string, number> };

export type CommitResult = "committed" | "duplicate";

export interface FirestoreClient {
  beginTransaction(): Promise<string>;
  getDocument(path: string, transaction?: string): Promise<DocumentFields | null>;
  commit(writes: DocumentWrite[], transaction?: string): Promise<CommitResult>;
  rollback(transaction: string): Promise<void>;
  lookupUidByEmail(email: string): Promise<string | null>;
  findActiveAccount(uid: string): Promise<ActiveAccount | null>;
}

export interface ActiveAccount {
  email: string | null;
}

const encodeValue = (value: FieldValue): EncodedField => {
  if (value === null) return { nullValue: null };
  if (isDate(value)) return { timestampValue: value.toISOString() };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  return { integerValue: String(Math.trunc(value)) };
};

const encodeFields = (fields: Record<string, FieldValue>): Record<string, EncodedField> =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encodeValue(value)]));

const decodeValue = (value: EncodedField): DecodedFieldValue => {
  if ("nullValue" in value) return null;
  if (typeof value.stringValue === "string") return value.stringValue;
  if (typeof value.booleanValue === "boolean") return value.booleanValue;
  if (typeof value.integerValue === "string") return Number(value.integerValue);
  if (typeof value.timestampValue === "string") return new Date(value.timestampValue);
  return UNSUPPORTED_VALUE;
};

const decodeFields = (
  fields: Record<string, EncodedField> | undefined,
): DocumentFields =>
  Object.fromEntries(
    Object.entries(fields ?? {}).map(([key, value]) => [key, decodeValue(value)]),
  );

const errorStatus = async (response: Response): Promise<string | null> => {
  try {
    const body = await response.json<{ error?: { status?: unknown } }>();
    return typeof body.error?.status === "string" ? body.error.status : null;
  } catch {
    return null;
  }
};

export const createFirestoreClient = (options: {
  projectId: string;
  getToken: () => Promise<string>;
  onUnauthorised?: () => void;
  fetch: typeof fetch;
}): FirestoreClient => {
  const { projectId, getToken, onUnauthorised, fetch: fetchImpl } = options;
  const documentsRoot = `projects/${projectId}/databases/(default)/documents`;
  const base = `https://firestore.googleapis.com/v1/${documentsRoot}`;

  const send = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const token = await getToken();
    const headers: RequestHeaders = { authorization: `Bearer ${token}` };
    if (init.body) headers["content-type"] = "application/json";
    const response = await fetchImpl(url, { ...init, headers });
    if (response.status === 401) onUnauthorised?.();
    return response;
  };

  const toWrite = (write: DocumentWrite): FirestoreWrite => {
    const name = `${documentsRoot}/${write.path}`;
    if (write.kind === "create") {
      return {
        update: { name, fields: encodeFields(write.fields) },
        currentDocument: { exists: false },
      };
    }
    if (write.kind === "merge") {
      return {
        update: { name, fields: encodeFields(write.fields) },
        updateMask: { fieldPaths: Object.keys(write.fields) },
      };
    }
    return {
      transform: {
        document: name,
        fieldTransforms: Object.entries(write.increments).map(([fieldPath, amount]) => ({
          fieldPath,
          increment: { integerValue: String(amount) },
        })),
      },
    };
  };

  return {
    async beginTransaction() {
      const response = await send(`${base}:beginTransaction`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new UpstreamError(`beginTransaction failed: ${response.status}`);
      const body = await response.json<{ transaction?: unknown }>();
      if (typeof body.transaction !== "string") throw new UpstreamError("No transaction id");
      return body.transaction;
    },

    async getDocument(path, transaction) {
      const query = transaction ? `?transaction=${encodeURIComponent(transaction)}` : "";
      const encodedPath = path.split("/").map(encodeURIComponent).join("/");
      const response = await send(`${base}/${encodedPath}${query}`);
      if (response.status === 404 && (await errorStatus(response)) === "NOT_FOUND") return null;
      if (!response.ok) throw new UpstreamError(`getDocument failed: ${response.status}`);
      const body = await response.json<{
        fields?: Record<string, EncodedField>;
      }>();
      return decodeFields(body.fields);
    },

    async commit(writes, transaction) {
      const payload: CommitPayload = { writes: writes.map(toWrite) };
      if (transaction) payload.transaction = transaction;
      const response = await send(`${base}:commit`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (response.ok) return "committed";
      const status = await errorStatus(response);
      if (status === "ALREADY_EXISTS") return "duplicate";
      throw new UpstreamError(`commit failed: ${response.status}`);
    },

    async rollback(transaction) {
      const response = await send(`${base}:rollback`, {
        method: "POST",
        body: JSON.stringify({ transaction }),
      });
      if (!response.ok) throw new UpstreamError(`rollback failed: ${response.status}`);
    },

    async lookupUidByEmail(email) {
      const response = await send(
        `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`,
        { method: "POST", body: JSON.stringify({ email: [email] }) },
      );
      if (response.status === 400) return null;
      if (!response.ok) throw new UpstreamError(`accounts:lookup failed: ${response.status}`);
      const body = await response.json<{
        users?: { localId?: unknown; emailVerified?: unknown; disabled?: unknown }[];
      }>();
      if (body.users?.length !== 1) return null;
      const [user] = body.users;
      if (user.emailVerified !== true || user.disabled === true) return null;
      return isSafeUid(user.localId) ? user.localId : null;
    },

    async findActiveAccount(uid) {
      const response = await send(
        `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`,
        { method: "POST", body: JSON.stringify({ localId: [uid] }) },
      );
      if (response.status === 400) return null;
      if (!response.ok) throw new UpstreamError(`accounts:lookup failed: ${response.status}`);
      const body = await response.json<{
        users?: { disabled?: unknown; email?: unknown }[];
      }>();
      if (body.users?.length !== 1) return null;
      const [user] = body.users;
      if (user.disabled === true) return null;
      const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
      return { email: email === "" ? null : email };
    },
  };
};
