import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isMainThread } from "node:worker_threads";

export const lockFileFor = (dir: string): string => `${path.resolve(dir)}.lock`;

const claimDirectoryFor = (lockFile: string): string => `${lockFile}.claims`;

export const LOCK_CONTENT_GRACE_MS = 5000;

const ACQUIRE_ATTEMPTS = 5;

const ownClaimsKey = Symbol.for("pokemon-tcg-pocket.store-lock.own-claims");
const sharedWithOwnClaims = globalThis as typeof globalThis & { [ownClaimsKey]?: Set<string> };
const ownClaims: Set<string> = (sharedWithOwnClaims[ownClaimsKey] ??= new Set<string>());

export class StoreLockBusyError extends Error {}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const errorCode = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
};

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) !== "ESRCH";
  }
};

const pidFrom = (contents: string): number | undefined => {
  const held = Number.parseInt(contents.trim(), 10);
  return Number.isInteger(held) && held > 0 ? held : undefined;
};

const holderOf = (contents: string): string => {
  const held = pidFrom(contents);
  return held === undefined ? "a process that has not written its pid yet" : `process ${held}`;
};

export const heldMessage = (lockFile: string, contents: string): string =>
  `Store lock ${lockFile} is held by ${holderOf(contents)}; wait for that run to finish, ` +
  `or remove the lock file if the process is gone`;

export const displacedMessage = (lockFile: string, current: string | undefined, moved: string): string => {
  const holder = current === undefined ? "no process, because the lock has been released" : holderOf(current);
  return (
    `Store lock ${lockFile} was taken by ${holder} while a reclaim was moving the stale lock aside; ` +
    `the displaced lock is left at ${moved}`
  );
};

export const claimHeldMessage = (claim: string, held: number | undefined, retry: boolean): string => {
  if (held === undefined) {
    return `Store lock claim ${claim} has not written its pid yet; another run is starting, so retry shortly`;
  }
  const suffix = retry ? "; another run is starting, so retry shortly" : "";
  return (
    `Store lock claim ${claim} is held by process ${held}; wait for that run to finish, ` +
    `or remove that claim file if the process is gone${suffix}`
  );
};

export const ownClaimHeldMessage = (claim: string, held: number): string =>
  `Store lock claim ${claim} is held by process ${held}, which is this process: a store lock call is still running in it; ` +
  "the claim clears when that call ends";

export const claimMismatchMessage = (claim: string): string =>
  `Store lock claim ${claim} did not read back this process's pid`;

export const mainThreadMessage =
  "Store lock can only be taken on the main thread, because worker threads share the process pid but not its record of claims";

export const changingMessage = (lockFile: string): string =>
  `Store lock ${lockFile} kept changing while this run was acquiring it, so retry the run`;

const warnReclaim = (lockFile: string, contents: string): void => {
  const held = pidFrom(contents);
  const holder =
    held === undefined
      ? "no pid"
      : held === process.pid
        ? `pid ${held}, which is this process and holds no claim`
        : `pid ${held}, which is not running`;
  console.warn(`Store lock ${lockFile} holds ${holder}; reclaiming it`);
};

const writePidAndClose = (fd: number): void => {
  let writeFailure: { error: unknown } | undefined;
  try {
    fs.writeFileSync(fd, String(process.pid));
  } catch (error) {
    writeFailure = { error };
  }
  try {
    fs.closeSync(fd);
  } catch (closeError) {
    if (writeFailure === undefined) throw closeError;
    throw new AggregateError(
      [writeFailure.error, closeError],
      `${errorMessage(writeFailure.error)}; closing the store lock file also failed`,
      { cause: closeError }
    );
  }
  if (writeFailure !== undefined) throw writeFailure.error;
};

const tryCreate = (lockFile: string): boolean => {
  let fd: number;
  try {
    fd = fs.openSync(lockFile, "wx");
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
    return false;
  }
  try {
    writePidAndClose(fd);
  } catch (error) {
    throw failedWithCleanup(error, () => fs.rmSync(lockFile, { force: true }));
  }
  return true;
};

const readLockContents = (lockFile: string): string | undefined => {
  try {
    return fs.readFileSync(lockFile, "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") return undefined;
    throw error;
  }
};

const lockAgeMs = (lockFile: string): number | undefined => {
  try {
    return Date.now() - fs.statSync(lockFile).mtimeMs;
  } catch (error) {
    if (errorCode(error) === "ENOENT") return undefined;
    throw error;
  }
};

const entriesIfPresent = (claimsDir: string): string[] | undefined => {
  try {
    return fs.readdirSync(claimsDir);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return undefined;
    throw error;
  }
};

const removeEmptyClaimsDirectory = (claimsDir: string): void => {
  try {
    fs.rmdirSync(claimsDir);
  } catch (error) {
    const code = errorCode(error);
    if (code === "EPERM") {
      const entries = entriesIfPresent(claimsDir);
      if (entries === undefined || entries.length > 0) return;
      try {
        fs.rmdirSync(claimsDir);
        return;
      } catch (retryError) {
        const retryCode = errorCode(retryError);
        if (retryCode === "ENOENT" || retryCode === "ENOTEMPTY" || retryCode === "EEXIST") return;
        if (retryCode === "EPERM") {
          const retryEntries = entriesIfPresent(claimsDir);
          if (retryEntries === undefined || retryEntries.length > 0) return;
        }
        throw retryError;
      }
    }
    if (code !== "ENOENT" && code !== "ENOTEMPTY" && code !== "EEXIST") throw error;
  }
};

const removeClaim = (lockFile: string, claim: string): void => {
  try {
    fs.rmSync(claim, { force: true });
  } finally {
    ownClaims.delete(claim);
  }
  const claimsDir = claimDirectoryFor(lockFile);
  try {
    removeEmptyClaimsDirectory(claimsDir);
  } catch (error) {
    console.warn(
      `Store lock claims directory ${claimsDir} could not be removed (${errorCode(error)}); leaving it in place`
    );
  }
};

export const cleanupFailureMessage = (original: string | undefined, cleanups: string[]): string =>
  original === undefined
    ? `store lock cleanup failed: ${cleanups.join("; ")}`
    : `${original}; store lock cleanup also failed: ${cleanups.join("; ")}`;

class StoreLockCleanupError extends AggregateError {
  readonly original: string | undefined;
  readonly cleanups: string[];

  constructor(errors: unknown[], original: string | undefined, cleanups: string[]) {
    super(errors, cleanupFailureMessage(original, cleanups));
    this.name = "AggregateError";
    this.original = original;
    this.cleanups = cleanups;
  }
}

const withCleanupErrors = (error: unknown, cleanupErrors: unknown[]): AggregateError => {
  const labelled = error instanceof StoreLockCleanupError && error.original !== undefined ? error : undefined;
  const originals: unknown[] = error instanceof AggregateError ? error.errors.map((entry: unknown) => entry) : [error];
  const original = labelled?.original ?? errorMessage(error);
  const cleanups = [...(labelled?.cleanups ?? []), ...cleanupErrors.map(errorMessage)];
  return new StoreLockCleanupError([...originals, ...cleanupErrors], original, cleanups);
};

const isErrorLike = (value: unknown): value is Error =>
  typeof value === "object" && value !== null && "message" in value;

const failedWithCleanup = (error: unknown, cleanup: () => void): Error => {
  try {
    cleanup();
  } catch (cleanupError) {
    return withCleanupErrors(error, [cleanupError]);
  }
  if (isErrorLike(error)) return error;
  throw error;
};

const isYoung = (file: string): boolean => {
  const age = lockAgeMs(file);
  return age !== undefined && age < LOCK_CONTENT_GRACE_MS;
};

const blocksReclaim = (lockFile: string, contents: string): boolean => {
  const held = pidFrom(contents);
  if (held === process.pid) return false;
  if (held !== undefined) return isRunning(held);
  return isYoung(lockFile);
};

const lockIsAbsent = (lockFile: string): boolean => {
  try {
    return readLockContents(lockFile) === undefined;
  } catch {
    return false;
  }
};

const removeStaleClaims = (lockFile: string, ownClaim: string): void => {
  const claimsDir = claimDirectoryFor(lockFile);
  const entries = fs.readdirSync(claimsDir, { withFileTypes: true });
  for (const entry of entries) {
    const candidate = path.join(claimsDir, entry.name);
    if (candidate === ownClaim) continue;
    if (!entry.isFile()) continue;

    const contents = readLockContents(candidate);
    if (contents === undefined) continue;

    const namedPid = pidFrom(entry.name.split("-", 1)[0]);
    const contentPid = pidFrom(contents);
    if (namedPid !== undefined && contentPid !== undefined && namedPid !== contentPid) {
      throw new Error(`Store lock claim ${candidate} has conflicting owner pids`);
    }
    const held = namedPid ?? contentPid;
    if (held === process.pid) {
      if (ownClaims.has(candidate)) throw new Error(ownClaimHeldMessage(candidate, held));
      console.warn(`Store lock claim ${candidate} names this process but was not created by it; reclaiming it`);
      fs.rmSync(candidate, { force: true });
      continue;
    }
    if (held !== undefined) {
      if (isRunning(held)) {
        const lockAbsent = lockIsAbsent(lockFile);
        throw new StoreLockBusyError(claimHeldMessage(candidate, held, lockAbsent && isYoung(candidate)));
      }
    } else {
      const age = lockAgeMs(candidate);
      if (age === undefined) continue;
      if (age < LOCK_CONTENT_GRACE_MS) {
        const lockAbsent = lockIsAbsent(lockFile);
        throw new StoreLockBusyError(claimHeldMessage(candidate, undefined, lockAbsent));
      }
    }

    warnReclaim(lockFile, held === undefined ? contents : String(held));
    fs.rmSync(candidate, { force: true });
  }
};

const writeClaim = (lockFile: string, claim: string): boolean => {
  let fd: number;
  try {
    fd = fs.openSync(claim, "wx");
  } catch (error) {
    const code = errorCode(error);
    if (code === "ENOENT" || code === "EEXIST") return false;
    throw error;
  }
  ownClaims.add(claim);
  try {
    writePidAndClose(fd);
  } catch (error) {
    throw failedWithCleanup(error, () => removeClaim(lockFile, claim));
  }
  return true;
};

const createClaim = (lockFile: string): string => {
  const claimsDir = claimDirectoryFor(lockFile);
  for (let attempt = 0; attempt < ACQUIRE_ATTEMPTS; attempt += 1) {
    try {
      fs.mkdirSync(claimsDir, { recursive: true });
    } catch (error) {
      if (errorCode(error) === "ENOENT") continue;
      throw error;
    }
    const claim = path.join(claimsDir, `${process.pid}-${randomUUID()}`);
    if (!writeClaim(lockFile, claim)) continue;

    let owned: boolean;
    try {
      removeStaleClaims(lockFile, claim);
      owned = readLockContents(claim) === String(process.pid);
    } catch (error) {
      throw failedWithCleanup(error, () => removeClaim(lockFile, claim));
    }
    if (!owned) {
      const mismatch = new Error(claimMismatchMessage(claim));
      const failure = failedWithCleanup(mismatch, () => removeClaim(lockFile, claim));
      if (failure !== mismatch) throw failure;
      continue;
    }
    return claim;
  }

  throw new StoreLockBusyError(changingMessage(lockFile));
};

const reclaimStale = (lockFile: string, inspected: string): void => {
  const current = readLockContents(lockFile);
  if (current === undefined) return;
  if (current !== inspected) {
    if (blocksReclaim(lockFile, current)) throw new StoreLockBusyError(heldMessage(lockFile, current));
    return;
  }

  const moved = `${lockFile}.${process.pid}.${randomUUID()}.reclaim`;
  try {
    fs.renameSync(lockFile, moved);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return;
    throw error;
  }

  const movedContents = readLockContents(moved);
  if (movedContents === undefined) return;
  if (movedContents === inspected) {
    fs.rmSync(moved, { force: true });
    warnReclaim(lockFile, inspected);
    return;
  }

  try {
    fs.linkSync(moved, lockFile);
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
    throw new Error(displacedMessage(lockFile, readLockContents(lockFile), moved), { cause: error });
  }
  fs.rmSync(moved, { force: true });
  if (blocksReclaim(lockFile, movedContents)) throw new StoreLockBusyError(heldMessage(lockFile, movedContents));
};

const acquire = (lockFile: string): string => {
  const claim = createClaim(lockFile);
  try {
    for (let attempt = 0; attempt < ACQUIRE_ATTEMPTS; attempt += 1) {
      if (tryCreate(lockFile)) return claim;

      const contents = readLockContents(lockFile);
      if (contents === undefined) continue;

      if (blocksReclaim(lockFile, contents)) throw new StoreLockBusyError(heldMessage(lockFile, contents));

      reclaimStale(lockFile, contents);
    }

    throw new StoreLockBusyError(changingMessage(lockFile));
  } catch (error) {
    throw failedWithCleanup(error, () => removeClaim(lockFile, claim));
  }
};

const release = (lockFile: string): void => {
  const contents = readLockContents(lockFile);
  if (contents === undefined || pidFrom(contents) !== process.pid) return;
  fs.rmSync(lockFile, { force: true });
};

const releaseAndRemoveClaim = (lockFile: string, claim: string): unknown[] => {
  const errors: unknown[] = [];
  try {
    release(lockFile);
  } catch (error) {
    errors.push(error);
  }
  try {
    removeClaim(lockFile, claim);
  } catch (error) {
    errors.push(error);
  }
  return errors;
};

const isThenable = <T>(value: T): value is T & PromiseLike<unknown> =>
  (typeof value === "object" || typeof value === "function") &&
  value !== null &&
  "then" in value &&
  typeof value.then === "function";

export type SyncResult<T> = T extends PromiseLike<unknown> ? never : unknown;

export const withStoreLock = <T>(dir: string, fn: () => T & SyncResult<T>): T => {
  if (!isMainThread) throw new Error(mainThreadMessage);
  const lockFile = lockFileFor(dir);
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const claim = acquire(lockFile);
  let result: T;
  try {
    result = fn();
    if (isThenable(result)) {
      Promise.resolve(result).catch((error: unknown) => {
        console.error(`Store lock callback returned a promise that later rejected: ${errorMessage(error)}`);
      });
      throw new TypeError("store lock callback must be synchronous, but it returned a promise");
    }
  } catch (callbackError) {
    const cleanupErrors = releaseAndRemoveClaim(lockFile, claim);
    if (cleanupErrors.length === 0) throw callbackError;
    throw withCleanupErrors(callbackError, cleanupErrors);
  }
  const cleanupErrors = releaseAndRemoveClaim(lockFile, claim);
  if (cleanupErrors.length === 1) throw cleanupErrors[0];
  if (cleanupErrors.length > 1) {
    throw new StoreLockCleanupError(cleanupErrors, undefined, cleanupErrors.map(errorMessage));
  }
  return result;
};
