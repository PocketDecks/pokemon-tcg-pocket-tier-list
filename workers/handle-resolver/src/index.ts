interface Env {
  PLC_DIRECTORY_URL?: string;
  DNS_OVER_HTTPS_URL?: string;
}

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=300",
    },
  });

const HANDLE_PATTERN = /^[a-z0-9][a-z0-9.-]*[a-z0-9]$/i;

const resolveViaDns = async (handle: string, dohUrl: string): Promise<string | null> => {
  const url = new URL(dohUrl);
  url.searchParams.set("name", `_atproto.${handle}`);
  url.searchParams.set("type", "TXT");
  const response = await fetch(url.toString(), {
    headers: { accept: "application/dns-json" },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    Answer?: { data?: string }[];
  };
  for (const answer of data.Answer ?? []) {
    const value = (answer.data ?? "").replaceAll('"', "").trim();
    if (value.startsWith("did=")) return value.slice(4);
  }
  return null;
};

const resolveViaWellKnown = async (handle: string): Promise<string | null> => {
  const response = await fetch(`https://${handle}/.well-known/atproto-did`, {
    redirect: "follow",
  });
  if (!response.ok) return null;
  const text = (await response.text()).trim();
  return text.startsWith("did:") ? text : null;
};

interface PlcDirectoryDocument {
  did?: string;
  alsoKnownAs?: string[];
  verificationMethod?: { id?: string }[];
  service?: { id?: string; type?: string; serviceEndpoint?: string }[];
  [key: string]: unknown;
}

const fetchPlcDirectory = async (did: string, plcUrl: string): Promise<PlcDirectoryDocument | null> => {
  const response = await fetch(`${plcUrl.replace(/\/$/, "")}/${encodeURIComponent(did)}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) return null;
  return (await response.json()) as PlcDirectoryDocument;
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }
    if (url.pathname !== "/xrpc/com.atproto.identity.resolveHandle") {
      return jsonResponse({ error: "NotFound", message: "Unknown XRPC method" }, 404);
    }
    const handle = url.searchParams.get("handle") ?? "";
    if (!HANDLE_PATTERN.test(handle) || handle.length > 253) {
      return jsonResponse({ error: "InvalidRequest", message: "Invalid handle" }, 400);
    }
    const dohUrl = env.DNS_OVER_HTTPS_URL ?? "https://cloudflare-dns.com/dns-query";
    let did = await resolveViaDns(handle, dohUrl).catch(() => null);
    if (did === null) did = await resolveViaWellKnown(handle).catch(() => null);
    if (did === null || !did.startsWith("did:")) {
      return jsonResponse({ error: "NotFound", message: `Could not resolve handle ${handle}` }, 404);
    }
    const plcUrl = env.PLC_DIRECTORY_URL ?? "https://plc.directory";
    const documentRecord = await fetchPlcDirectory(did, plcUrl).catch(() => null);
    const body: { did: string; didDoc?: PlcDirectoryDocument } = { did };
    if (documentRecord !== null) body.didDoc = documentRecord;
    return jsonResponse(body);
  },
};
