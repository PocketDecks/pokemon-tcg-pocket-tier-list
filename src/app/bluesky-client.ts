import { Agent } from "@atproto/api";
import { BrowserOAuthClient } from "@atproto/oauth-client-browser";

export const BLUESKY_CLIENT_ID = "https://pocketdecks.top/client-metadata.json";
export const BLUESKY_HANDLE_RESOLVER = "https://handle.pocketdecks.top";
export const BLUESKY_REDIRECT_URI = "https://pocketdecks.top/deck/";

const CLIENT_METADATA = {
  client_id: BLUESKY_CLIENT_ID,
  client_name: "PocketDecks",
  client_uri: "https://pocketdecks.top",
  logo_uri: "https://pocketdecks.top/logo.png",
  redirect_uris: [BLUESKY_REDIRECT_URI] as [string, ...string[]],
  scope: "atproto blob:image/* include:app.bsky.authCreatePosts",
  grant_types: ["authorization_code", "refresh_token"] as ["authorization_code", "refresh_token"],
  response_types: ["code"] as ["code"],
  token_endpoint_auth_method: "none" as const,
  application_type: "web" as const,
  dpop_bound_access_tokens: true,
};

export interface BlueskyPostResult {
  uri: string;
  cid: string;
}

let clientPromise: Promise<BrowserOAuthClient> | null = null;

const loadClient = (): Promise<BrowserOAuthClient> => {
  clientPromise ??= Promise.resolve(
    new BrowserOAuthClient({
      clientMetadata: CLIENT_METADATA,
      handleResolver: BLUESKY_HANDLE_RESOLVER,
    })
  );
  return clientPromise;
};

export const restoreBlueskySession = async (): Promise<{ did: string } | null> => {
  if (typeof indexedDB === "undefined") return null;
  const client = await loadClient();
  await client.init();
  try {
    const session = await client.restore(window.localStorage.getItem("pocketdecks-bluesky-did") ?? "");
    return { did: session.sub };
  } catch {
    return null;
  }
};

export const signInToBluesky = async (handle: string): Promise<void> => {
  const client = await loadClient();
  const session = await client.signIn(handle.trim(), { state: "bluesky-publish" });
  window.localStorage.setItem("pocketdecks-bluesky-did", session.sub);
};

export const disconnectBluesky = async (did: string): Promise<void> => {
  const client = await loadClient();
  await client.revoke(did);
  window.localStorage.removeItem("pocketdecks-bluesky-did");
};

export const postToBlueskyAccount = async ({
  did,
  text,
  imageBytes,
  altText,
  aspectRatio,
}: {
  did: string;
  text: string;
  imageBytes: Uint8Array;
  altText: string;
  aspectRatio: { width: number; height: number };
}): Promise<BlueskyPostResult> => {
  const client = await loadClient();
  const session = await client.restore(did);
  const agent = new Agent(session);
  const uploaded = await agent.uploadBlob(imageBytes, { encoding: "image/png" });
  const created = await agent.post({
    text,
    embed: {
      $type: "app.bsky.embed.images",
      images: [
        {
          alt: altText,
          image: uploaded.data.blob,
          aspectRatio,
        },
      ],
    },
  });
  return { uri: created.uri, cid: created.cid };
};
