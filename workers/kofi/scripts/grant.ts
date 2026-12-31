import { readFile } from "node:fs/promises";
import { describeFailure } from "../src/errors";
import { createFirestoreClient } from "../src/firestore";
import { createTokenProvider, parseServiceAccount } from "../src/google-auth";
import type { ServiceAccount } from "../src/google-auth";
import {
  grantManually,
  isManualGrantRefusal,
  ManualGrantRefusal,
  resolveGrantUid,
} from "../src/manual-grant";
import type { ManualGrantOutcome } from "../src/manual-grant";
import { parseGrantArgs, resolveUserPath, USAGE, UsageError } from "./grant-args";
import type { GrantArgs } from "./grant-args";
import { RemoteGrantError, runRemoteGrant } from "./grant-remote";

const loadServiceAccount = async (path: string): Promise<ServiceAccount> => {
  let text: string;
  try {
    text = await readFile(resolveUserPath(path, process.env, process.cwd()), "utf8");
  } catch {
    throw new UsageError("The key file could not be read");
  }
  try {
    return parseServiceAccount(text);
  } catch {
    throw new UsageError("The key file is not a service account JSON key");
  }
};

const loadToken = async (path: string): Promise<string> => {
  let text: string;
  try {
    text = await readFile(resolveUserPath(path, process.env, process.cwd()), "utf8");
  } catch {
    throw new UsageError("The token file could not be read");
  }
  const token = text.trim();
  if (!token) throw new UsageError("The token file is empty");
  return token;
};

const describeExpiry = (date: Date | null, fallback: string): string =>
  date ? date.toISOString() : fallback;

const report = (outcome: ManualGrantOutcome): string => {
  const lines = [
    outcome.dryRun ? "Dry run: nothing was written" : "Grant written",
    `payment: ${outcome.paymentId}`,
    `uid: ${outcome.uid}`,
    `months: ${outcome.months}`,
    `result: ${outcome.status}`,
    `old expiry: ${describeExpiry(outcome.previousExpiry, "none")}`,
    `new expiry: ${outcome.status === "granted" ? describeExpiry(outcome.newExpiry, "none") : "unchanged (lifetime)"}`,
  ];
  return lines.join("\n");
};

const main = async (): Promise<number> => {
  let args: GrantArgs;
  try {
    args = parseGrantArgs(process.argv.slice(2));
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${USAGE}`);
      return 2;
    }
    throw error;
  }
  if (args.help) {
    console.log(USAGE);
    return 0;
  }

  try {
    if (args.tokenFile !== undefined) {
      const outcome = await runRemoteGrant({
        url: args.url,
        token: await loadToken(args.tokenFile),
        paymentId: args.paymentId,
        uid: args.uid,
        email: args.email,
        months: args.months,
        dryRun: args.dryRun,
        fetch,
      });
      console.log(report(outcome));
      return 0;
    }
    const account = await loadServiceAccount(args.keyPath);
    const getToken = createTokenProvider({ serviceAccount: account, fetch });
    const client = createFirestoreClient({
      projectId: account.projectId,
      getToken,
      onUnauthorised: getToken.invalidate,
      fetch,
    });
    const uid = await resolveGrantUid(client, { uid: args.uid, email: args.email });
    if (uid === null) {
      throw new ManualGrantRefusal("no single verified, enabled account for that email");
    }
    const outcome = await grantManually({
      client,
      paymentId: args.paymentId,
      uid,
      months: args.months,
      dryRun: args.dryRun,
      now: new Date(),
    });
    console.log(report(outcome));
    return 0;
  } catch (error) {
    if (error instanceof RemoteGrantError) {
      console.error(`Grant failed: ${error.message}`);
      return 1;
    }
    if (error instanceof UsageError) {
      console.error(error.message);
      return 2;
    }
    if (isManualGrantRefusal(error)) {
      console.error(`Refused: ${error.message}`);
      return 1;
    }
    console.error(
      `Grant failed: ${describeFailure(error)}. A rerun is safe, because it checks the payment status again.`,
    );
    return 1;
  }
};

process.exitCode = await main();
