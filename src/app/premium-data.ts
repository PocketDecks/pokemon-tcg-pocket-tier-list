import { queryClient } from "./query-client";
import { dataVersionKey } from "./query-keys";
import { parseJsonValue, isJsonObject } from "./json";
import type { JsonValue } from "./json";

export class PremiumAccessError extends Error {
  constructor(name: string) {
    super(`Premium data ${name} is not available to this account`);
    this.name = "PremiumAccessError";
  }
}

const DATA_VERSION_PATTERN = /^[0-9a-f]{16}$/;
const stampKey = [...dataVersionKey, "stamp"] as const;

const requestDataVersion = async (fresh = false): Promise<string> => {
  const response = await (fresh
    ? fetch("/data/data-version.json", { cache: "no-store" })
    : fetch("/data/data-version.json"));
  if (!response.ok) {
    throw new Error(
      `Failed to fetch data-version.json: ${response.status} ${response.statusText}`
    );
  }
  const data: unknown = await response.json();
  const premium = isJsonObject(data) ? data.premium : undefined;
  if (typeof premium !== "string" || !DATA_VERSION_PATTERN.test(premium)) {
    throw new Error("data-version.json has no premium version");
  }
  return premium;
};

// The version file is public, so it lives under its own key and survives
// sign-out. Failures are not kept: a failed query is fetched again next time.
export const loadDataVersion = (): Promise<string> =>
  queryClient.fetchQuery({
    queryKey: dataVersionKey,
    queryFn: () =>
      requestDataVersion().then((version) => {
        queryClient.setQueryData(stampKey, (queryClient.getQueryData<number>(stampKey) ?? 0) + 1);
        return version;
      }),
    staleTime: Infinity,
  });

// Concurrent callers share the one in-flight request.
const refreshDataVersion = (stale: string, stamp: number): Promise<string> => {
  const refreshKey = [...dataVersionKey, "refresh", stale, stamp];
  return queryClient
    .fetchQuery({
      queryKey: refreshKey,
      queryFn: () =>
        requestDataVersion(true).then((next) => {
          if (next !== stale) {
            queryClient.setQueryData(dataVersionKey, next);
            queryClient.setQueryData(stampKey, (queryClient.getQueryData<number>(stampKey) ?? 0) + 1);
          }
          return next;
        }),
      staleTime: Infinity,
    })
    .then((next) => {
      if (next === stale) queryClient.removeQueries({ queryKey: refreshKey, exact: true });
      return next;
    });
};

const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const isPermissionDenied = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "permission-denied";

interface StoredArtefact {
  payload: string;
  sha256: string;
}

const parseStoredArtefact = (value: unknown): StoredArtefact | null => {
  if (typeof value !== "object" || value === null) return null;
  if (!("payload" in value) || typeof value.payload !== "string") return null;
  if (!("sha256" in value) || typeof value.sha256 !== "string") return null;
  return { payload: value.payload, sha256: value.sha256 };
};

const loadArtefactAtVersion = async (
  name: string,
  version: string
): Promise<{ found: true; value: JsonValue } | { found: false }> => {
  const [{ doc, getDoc, getFirestore }, { default: app }] = await Promise.all([
    import("./firestore-lite"),
    import("../config/firebase"),
  ]);
  const reference = doc(getFirestore(app), "premiumData", version, "artefacts", name);

  // Access is decided by the entitlements document in firestore.rules, not by
  // token claims, so a refreshed token would get the same answer. One read only.
  let snapshot;
  try {
    snapshot = await getDoc(reference);
  } catch (error) {
    if (isPermissionDenied(error)) throw new PremiumAccessError(name);
    throw error;
  }

  if (!snapshot.exists()) {
    return { found: false };
  }
  const artefact = parseStoredArtefact(snapshot.data());
  if (!artefact) throw new Error(`Premium artefact ${name} has an invalid shape`);
  const { payload, sha256 } = artefact;
  if ((await sha256Hex(payload)) !== sha256) {
    const message = `Premium artefact ${name} failed its hash check`;
    console.error(message);
    throw new Error(message);
  }
  return { found: true, value: parseJsonValue(payload) };
};

export const loadPremiumArtefact = async (name: string): Promise<JsonValue> => {
  let version = await loadDataVersion();
  const stamp = queryClient.getQueryData<number>(stampKey) ?? 0;
  let result = await loadArtefactAtVersion(name, version);
  if (result.found) return result.value;

  version = await refreshDataVersion(version, stamp);
  const current = queryClient.getQueryData<string>(dataVersionKey);
  if (current !== undefined) version = current;
  result = await loadArtefactAtVersion(name, version);
  if (!result.found) {
    throw new Error(`Premium artefact ${name} is missing for version ${version}`);
  }
  return result.value;
};
