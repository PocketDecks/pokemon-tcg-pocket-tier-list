import { useEntitlement } from "../contexts/entitlement-state";
import { useAuth } from "../contexts/AuthContext";
import type { WindowId } from "../types/meta-windows";

export type AccountState = "loading" | "guest" | "free" | "supporter";

/**
 * The window ladder: guests see 30d, signed-in free accounts add 20d,
 * Supporters add 10d and the Since-expansion view. Loading renders the
 * guest-safe rung and never flashes a higher one as available.
 */
export const useAccountState = (): AccountState => {
  const { status } = useEntitlement();
  const { user, loading } = useAuth();
  if (loading || status === "loading") return "loading";
  if (user === null) return "guest";
  return status === "supporter" ? "supporter" : "free";
};

export const windowAllowedForAccount = (
  account: AccountState,
  window: WindowId
): boolean => {
  if (window === "30d") return true;
  if (account === "guest" || account === "loading") return false;
  if (window === "20d") return true;
  return account === "supporter";
};

/** null while the account's entitlement is still loading. */
const useIsPremium = (): boolean | null => {
  const { status } = useEntitlement();
  return status === "loading" ? null : status === "supporter";
};

export const usePremiumExpiry = (): number | null => useEntitlement().expiresAt;

export default useIsPremium;
