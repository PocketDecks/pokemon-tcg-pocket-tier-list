import { isDate } from "../src/values";

interface FakeState {
  commit?: Failure;
  read?: Failure & { transactionalOnly: boolean };
  rollback?: Failure;
  lookupMissAs400: boolean;
}

interface WireValue {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
}

type Fields = Record<string, WireValue>;

interface JwtSegment {
  alg?: unknown;
  aud?: unknown;
  scope?: unknown;
  iat?: unknown;
  exp?: unknown;
}

interface FakeWrite {
  update?: { name: string; fields: Fields };
  currentDocument?: { exists?: boolean };
  updateMask?: { fieldPaths: string[] };
  transform?: TransformWrite;
}

interface SeedFields {
  status?: unknown;
  months?: unknown;
  amountPence?: unknown;
  currency?: unknown;
  email?: unknown;
  premium?: unknown;
  source?: unknown;
  expiresAt?: unknown;
  updatedAt?: unknown;
  uid?: unknown;
  note?: unknown;
  matchedBy?: unknown;
  paymentId?: unknown;
}

export interface RecordedCall {
  method: string;
  url: string;
  body: unknown;
  authorization: string | null;
}

interface StoredDocument {
  fields: Fields;
  version: number;
}

interface TestUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  disabled: boolean;
}

interface Failure {
  status: number;
  body: unknown;
}

const TOKEN_URI = "https://oauth2.googleapis.com/token";
const REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/identitytoolkit",
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const failure = (status: number, code: string) =>
  json(status, { error: { code: status, status: code } });

const decodeValue = (value: WireValue): string | number | boolean | null | undefined => {
  if (typeof value.stringValue === "string") return value.stringValue;
  if (typeof value.integerValue === "string") return Number(value.integerValue);
  if (typeof value.booleanValue === "boolean") return value.booleanValue;
  if (typeof value.timestampValue === "string") return value.timestampValue;
  if ("nullValue" in value) return null;
  return undefined;
};

const fromBase64Url = (segment: string): Uint8Array => {
  const binary = atob(segment.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

const isRecord = (value: unknown): value is JwtSegment =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const decodeJson = (segment: string): JwtSegment => {
  const value: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(segment)));
  if (!isRecord(value)) throw new Error("JWT segment is not a JSON object");
  return value;
};

interface TransformWrite {
  document: string;
  fieldTransforms: { fieldPath: string; increment: { integerValue: string } }[];
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const isWireValue = (value: unknown): value is WireValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isLookupBody = (value: unknown): value is { email?: string[]; localId?: string[] } =>
  typeof value === "object" &&
  value !== null &&
  (!("email" in value) || value.email === undefined || isStringArray(value.email)) &&
  (!("localId" in value) || value.localId === undefined || isStringArray(value.localId));

const isCommitBody = (value: unknown): value is { writes: FakeWrite[]; transaction?: string } =>
  typeof value === "object" &&
  value !== null &&
  "writes" in value &&
  Array.isArray(value.writes) &&
  value.writes.every(isWireValue) &&
  (!("transaction" in value) || value.transaction === undefined || typeof value.transaction === "string");

export interface FakeGoogleOptions {
  publicKey: CryptoKey;
  projectId?: string;
  tokenUri?: string;
  now?: () => number;
  tokenLifetimeSeconds?: number;
}

const MAX_CLOCK_SKEW_SECONDS = 300;
const MAX_ASSERTION_LIFETIME_SECONDS = 3600;

export const createFakeGoogle = (options: FakeGoogleOptions) => {
  const {
    publicKey,
    projectId = "demo-project",
    tokenUri = TOKEN_URI,
    now = Date.now,
    tokenLifetimeSeconds = 3600,
  } = options;
  const docs = new Map<string, StoredDocument>();
  const users = new Map<string, TestUser[]>();
  const issuedTokens = new Map<string, number>();
  const transactions = new Map<string, Map<string, number>>();
  const calls: RecordedCall[] = [];
  const commitWrites: FakeWrite[][] = [];
  const rollbacks: string[] = [];
  const state: FakeState = { lookupMissAs400: false };
  let tokenCounter = 0;
  let transactionCounter = 0;

  const docRoot = `projects/${projectId}/databases/(default)/documents`;
  const fsBase = `https://firestore.googleapis.com/v1/${docRoot}`;
  const lookupUrl = `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`;
  const relative = (name: string) => name.slice(docRoot.length + 1);
  const versionOf = (path: string) => docs.get(path)?.version ?? 0;

  const store = (path: string, fields: Fields) => {
    docs.set(path, { fields, version: versionOf(path) + 1 });
  };

  const exchangeToken = async (raw: unknown, headers: Headers): Promise<Response> => {
    const invalid = () => json(400, { error: "invalid_grant" });
    if (typeof raw !== "string") return invalid();
    if (!(headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) {
      return invalid();
    }
    const form = new URLSearchParams(raw);
    if (form.get("grant_type") !== "urn:ietf:params:oauth:grant-type:jwt-bearer") return invalid();
    const parts = (form.get("assertion") ?? "").split(".");
    if (parts.length !== 3) return invalid();
    try {
      const header = decodeJson(parts[0]);
      const claims = decodeJson(parts[1]);
      if (header.alg !== "RS256") return invalid();
      const verified = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        publicKey,
        fromBase64Url(parts[2]),
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
      );
      if (!verified) return invalid();
      if (claims.aud !== tokenUri) return invalid();
      const { iat, exp } = claims;
      if (typeof iat !== "number" || typeof exp !== "number") return invalid();
      if (Math.abs(iat - now() / 1000) > MAX_CLOCK_SKEW_SECONDS) return invalid();
      if (exp - iat > MAX_ASSERTION_LIFETIME_SECONDS || exp <= iat) return invalid();
      const scopes = String(claims.scope ?? "").split(" ");
      if (!REQUIRED_SCOPES.every((scope) => scopes.includes(scope))) return invalid();
    } catch {
      return invalid();
    }
    tokenCounter += 1;
    const token = `access-${tokenCounter}`;
    issuedTokens.set(token, now() + tokenLifetimeSeconds * 1000);
    return json(200, {
      access_token: token,
      expires_in: tokenLifetimeSeconds,
      token_type: "Bearer",
    });
  };

  const commit = (body: { writes: FakeWrite[]; transaction?: string }): Response => {
    if (state.commit) return json(state.commit.status, state.commit.body);
    const { writes, transaction } = body;
    if (transaction !== undefined) {
      const reads = transactions.get(transaction);
      if (!reads) return failure(400, "INVALID_ARGUMENT");
      transactions.delete(transaction);
      for (const [path, version] of reads) {
        if (versionOf(path) !== version) return failure(409, "ABORTED");
      }
    }
    for (const write of writes) {
      const update = write.update;
      const precondition = write.currentDocument;
      if (update && precondition?.exists === false && docs.has(relative(update.name))) {
        return failure(409, "ALREADY_EXISTS");
      }
    }
    commitWrites.push(writes);
    for (const write of writes) {
      const update = write.update;
      const transform = write.transform;
      if (update) {
        const path = relative(update.name);
        const mask = write.updateMask?.fieldPaths;
        if (mask) {
          const next = { ...(docs.get(path)?.fields ?? {}) };
          for (const key of mask) next[key] = update.fields[key];
          store(path, next);
        } else {
          store(path, update.fields);
        }
      }
      if (transform) {
        const path = relative(transform.document);
        const next = { ...(docs.get(path)?.fields ?? {}) };
        for (const item of transform.fieldTransforms) {
          const current = Number(
            (next[item.fieldPath] as { integerValue?: string } | undefined)?.integerValue ?? 0,
          );
          next[item.fieldPath] = {
            integerValue: String(current + Number(item.increment.integerValue)),
          };
        }
        store(path, next);
      }
    }
    return json(200, { writeResults: writes.map(() => ({})), commitTime: "2026-11-08T12:00:00Z" });
  };

  const readDocument = (url: string): Response => {
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname.slice(`/v1/${docRoot}/`.length));
    const transaction = parsed.searchParams.get("transaction");
    if (state.read && (!state.read.transactionalOnly || transaction !== null)) {
      return json(state.read.status, state.read.body);
    }
    if (transaction !== null) {
      const reads = transactions.get(transaction);
      if (!reads) return failure(400, "INVALID_ARGUMENT");
      if (!reads.has(path)) reads.set(path, versionOf(path));
    }
    const stored = docs.get(path);
    if (!stored) return failure(404, "NOT_FOUND");
    return json(200, { name: `${docRoot}/${path}`, fields: stored.fields });
  };

  const lookup = (body: { email?: string[]; localId?: string[] }): Response => {
    const matches =
      body.localId !== undefined
        ? [...users.values()].flat().filter((user) => user.uid === String(body.localId?.[0] ?? ""))
        : (users.get(String(body.email?.[0] ?? "")) ?? []);
    if (matches.length === 0) {
      return state.lookupMissAs400 ? failure(400, "USER_NOT_FOUND") : json(200, {});
    }
    return json(200, {
      users: matches.map((user) => ({
        localId: user.uid,
        email: user.email ?? undefined,
        emailVerified: user.emailVerified,
        disabled: user.disabled,
      })),
    });
  };

  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    const raw = init?.body;
    const body: unknown = typeof raw === "string" && raw.startsWith("{") ? JSON.parse(raw) : raw;
    calls.push({ method, url, body, authorization: headers.get("authorization") });

    if (url === tokenUri && method === "POST") return exchangeToken(raw, headers);

    const authorization = headers.get("authorization") ?? "";
    const bearer = authorization.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
    const tokenExpiry = issuedTokens.get(bearer);
    if (tokenExpiry === undefined || now() >= tokenExpiry) {
      return failure(401, "UNAUTHENTICATED");
    }

    if (url === lookupUrl && method === "POST") {
      if (!isLookupBody(body)) return failure(400, "INVALID_ARGUMENT");
      return lookup(body);
    }

    if (url === `${fsBase}:beginTransaction` && method === "POST") {
      transactionCounter += 1;
      const id = btoa(`txn-${transactionCounter}`);
      transactions.set(id, new Map());
      return json(200, { transaction: id });
    }

    if (url === `${fsBase}:rollback` && method === "POST") {
      const id =
        typeof body === "object" && body !== null && "transaction" in body && typeof body.transaction === "string"
          ? body.transaction
          : "";
      rollbacks.push(id);
      if (state.rollback) return json(state.rollback.status, state.rollback.body);
      if (!transactions.has(id)) return failure(400, "INVALID_ARGUMENT");
      transactions.delete(id);
      return json(200, {});
    }

    if (url.startsWith(`${fsBase}/`) && method === "GET") return readDocument(url);

    if (url === `${fsBase}:commit` && method === "POST") {
      if (!isCommitBody(body)) return failure(400, "INVALID_ARGUMENT");
      return commit(body);
    }

    return failure(400, "INVALID_ARGUMENT");
  };

  const seed = (path: string, values: SeedFields) => {
    const fields: Fields = {};
    for (const [key, value] of Object.entries(values)) {
      if (typeof value === "string") fields[key] = { stringValue: value };
      else if (typeof value === "boolean") fields[key] = { booleanValue: value };
      else if (typeof value === "number") fields[key] = { integerValue: String(value) };
      else if (isDate(value)) fields[key] = { timestampValue: value.toISOString() };
      else if (value === null) fields[key] = { nullValue: null };
      else if (isWireValue(value)) fields[key] = value;
    }
    store(path, fields);
  };

  const read = (
    path: string,
  ): Record<string, string | number | boolean | null | undefined> | undefined => {
    const stored = docs.get(path);
    if (!stored) return undefined;
    return Object.fromEntries(
      Object.entries(stored.fields).map(([key, value]) => [key, decodeValue(value)]),
    );
  };

  return {
    fetch: fetchImpl,
    calls,
    commitWrites,
    rollbacks,
    seed,
    read,
    addUser: (
      email: string,
      uid: string,
      flags: { emailVerified?: boolean; disabled?: boolean; accountEmail?: string | null } = {},
    ) => {
      const key = email.toLowerCase();
      users.set(key, [
        ...(users.get(key) ?? []),
        {
          uid,
          email: flags.accountEmail === undefined ? key : flags.accountEmail,
          emailVerified: flags.emailVerified ?? true,
          disabled: flags.disabled ?? false,
        },
      ]);
    },
    failCommits: (status: number | undefined, body?: unknown) => {
      state.commit =
        status === undefined
          ? undefined
          : { status, body: body ?? { error: { code: status, status: "INTERNAL" } } };
    },
    failReads: (status: number, body?: unknown, transactionalOnly = false) => {
      state.read = {
        status,
        body: body ?? { error: { code: status, status: "INTERNAL" } },
        transactionalOnly,
      };
    },
    failRollbacks: (status: number) => {
      state.rollback = { status, body: { error: { code: status, status: "INTERNAL" } } };
    },
    lookupMissAs400: (enabled: boolean) => {
      state.lookupMissAs400 = enabled;
    },
    revokeTokens: () => {
      issuedTokens.clear();
    },
    openTransactions: () => transactions.size,
    docPaths: () => [...docs.keys()],
  };
};
