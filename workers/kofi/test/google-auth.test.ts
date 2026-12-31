import { beforeAll, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "../src/errors";
import { createTokenProvider, parseServiceAccount, signJwt } from "../src/google-auth";
import { generateTestKeys, serviceAccountJson } from "./keys";
import type { TestKeys } from "./keys";

const setup = () => {
    let clock = 1_800_000_000_000;
    let counter = 0;
    const fetchMock = vi.fn<typeof fetch>(async () => {
      counter += 1;
      return new Response(
        JSON.stringify({
          access_token: `token-${counter}`,
          expires_in: 3600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const provider = createTokenProvider({
      serviceAccount: parseServiceAccount(serviceAccountJson(keys.privateKeyPem)),
      fetch: fetchMock,
      now: () => clock,
    });
    return {
      provider,
      fetchMock,
      advance: (ms: number) => {
        clock += ms;
      },
    };
  };
let keys: TestKeys;

beforeAll(async () => {
  keys = await generateTestKeys();
});

const toBytes = (segment: string) => {
  const binary = atob(segment.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

interface JwtSegment {
  alg?: string;
  typ?: string;
  iss?: string;
  aud?: string;
  iat?: number;
  exp?: number;
  scope?: string;
}

const decodeSegment = (segment: string): JwtSegment => {
  const value: unknown = JSON.parse(new TextDecoder().decode(toBytes(segment)));
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("JWT segment is not a JSON object");
  }
  const claims: JwtSegment = {};
  if ("alg" in value && typeof value.alg === "string") claims.alg = value.alg;
  if ("typ" in value && typeof value.typ === "string") claims.typ = value.typ;
  if ("iss" in value && typeof value.iss === "string") claims.iss = value.iss;
  if ("aud" in value && typeof value.aud === "string") claims.aud = value.aud;
  if ("scope" in value && typeof value.scope === "string") claims.scope = value.scope;
  if ("iat" in value && typeof value.iat === "number") claims.iat = value.iat;
  if ("exp" in value && typeof value.exp === "number") claims.exp = value.exp;
  return claims;
};

describe("parseServiceAccount", () => {
  it("reads the fields the Worker needs", () => {
    const account = parseServiceAccount(serviceAccountJson(keys.privateKeyPem));
    expect(account.projectId).toBe("demo-project");
    expect(account.clientEmail).toBe("kofi-receiver@demo-project.iam.gserviceaccount.com");
  });

  it("throws on invalid JSON or missing fields", () => {
    expect(() => parseServiceAccount("nope")).toThrow();
    expect(() => parseServiceAccount(JSON.stringify({ project_id: "x" }))).toThrow();
  });
});

describe("signJwt", () => {
  it("produces the right claims and a verifiable RS256 signature", async () => {
    const account = parseServiceAccount(serviceAccountJson(keys.privateKeyPem));
    const jwt = await signJwt(account, 1_800_000_000);
    const [header, claims, signature] = jwt.split(".");
    expect(decodeSegment(header)).toMatchObject({ alg: "RS256", typ: "JWT" });
    const payload = decodeSegment(claims);
    expect(payload.iss).toBe(account.clientEmail);
    expect(payload.aud).toBe("https://oauth2.googleapis.com/token");
    expect(payload.iat).toBe(1_800_000_000);
    expect(payload.exp).toBe(1_800_003_600);
    expect(payload.scope?.split(" ").sort()).toEqual([
      "https://www.googleapis.com/auth/datastore",
      "https://www.googleapis.com/auth/identitytoolkit",
    ]);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      keys.publicKey,
      toBytes(signature),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(valid).toBe(true);
  });
});

describe("createTokenProvider", () => {

  it("posts the assertion to the token endpoint", async () => {
    const { provider, fetchMock } = setup();
    await provider();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(body.get("assertion")?.split(".")).toHaveLength(3);
  });

  it("reuses a cached token", async () => {
    const { provider, fetchMock, advance } = setup();
    expect(await provider()).toBe("token-1");
    advance(30 * 60 * 1000);
    expect(await provider()).toBe("token-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still reuses the token 150 seconds before expiry", async () => {
    const { provider, fetchMock, advance } = setup();
    expect(await provider()).toBe("token-1");
    advance(3450 * 1000);
    expect(await provider()).toBe("token-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes shortly before expiry", async () => {
    const { provider, fetchMock, advance } = setup();
    expect(await provider()).toBe("token-1");
    advance(3600 * 1000 - 30 * 1000);
    expect(await provider()).toBe("token-2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives concurrent callers a valid token and reuses the cache afterwards", async () => {
    const { provider, fetchMock } = setup();
    const [a, b] = await Promise.all([provider(), provider()]);
    expect(a).toMatch(/^token-\d+$/);
    expect(b).toMatch(/^token-\d+$/);
    const requests = fetchMock.mock.calls.length;
    expect(requests).toBeLessThanOrEqual(2);
    const later = await provider();
    expect(["token-1", "token-2"]).toContain(later);
    expect(fetchMock).toHaveBeenCalledTimes(requests);
  });

  it("drops the cached token when told it was rejected", async () => {
    const { provider, fetchMock } = setup();
    expect(await provider()).toBe("token-1");
    provider.invalidate();
    expect(await provider()).toBe("token-2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws an upstream error when a 200 response carries no token", async () => {
    const provider = createTokenProvider({
      serviceAccount: parseServiceAccount(serviceAccountJson(keys.privateKeyPem)),
      fetch: async () =>
        new Response(JSON.stringify({ expires_in: 3600 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      now: () => 1_800_000_000_000,
    });
    const failure = await provider().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(UpstreamError);
    if (!(failure instanceof Error)) throw new Error("expected an Error");
    expect(failure.message).toBe("token exchange returned no token");
  });

  it("throws when the token endpoint fails", async () => {
    const provider = createTokenProvider({
      serviceAccount: parseServiceAccount(serviceAccountJson(keys.privateKeyPem)),
      fetch: async () => new Response("denied", { status: 401 }),
      now: () => 1_800_000_000_000,
    });
    await expect(provider()).rejects.toThrow();
  });
});
