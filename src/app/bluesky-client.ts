import { Agent } from "@atproto/api";
import { BrowserOAuthClient } from "@atproto/oauth-client-browser";

export const BLUESKY_CLIENT_ID = "https://pocketdecks.top/client-metadata.json";
export const BLUESKY_HANDLE_RESOLVER = "https://handle.pocketdecks.top";
export const BLUESKY_REDIRECT_URI = "https://pocketdecks.top/deck/";

export interface BlueskyPostResult {
  uri: string;
  cid: string;
}

let clientPromise: Promise<BrowserOAuthClient> | null = null;

const loadClient = (): Promise<BrowserOAuthClient> => {
  clientPromise ??= BrowserOAuthClient.load({
    clientId: BLUESKY_CLIENT_ID,
    handleResolver: BLUESKY_HANDLE_RESOLVER,
  });
  return clientPromise;
};

export const restoreBlueskySession = async (): Promise<{ did: string } | null> => {
  const client = await loadClient();
  const result = await client.init();
  return result === undefined ? null : { did: result.session.sub };
};

export const signInToBluesky = async (handle: string): Promise<void> => {
  const client = await loadClient();
  await client.signInRedirect(handle.trim(), { state: "bluesky-publish" });
};

export const disconnectBluesky = async (did: string): Promise<void> => {
  const client = await loadClient();
  await client.revoke(did);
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
