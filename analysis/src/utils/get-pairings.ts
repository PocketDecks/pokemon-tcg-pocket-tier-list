import type { Pairing, Tournament } from "./types";
import { fetchLimitless, LimitlessError } from "./limitless-client";

const isPairing = (value: unknown): value is Pairing =>
  typeof value === "object" &&
  value !== null &&
  "winner" in value &&
  typeof value.winner === "string" &&
  "player1" in value &&
  typeof value.player1 === "string" &&
  "player2" in value &&
  typeof value.player2 === "string";

// Fetches a tournament's pairings and tags each with its tournament id.
// One pairing is one match: a match won 2-1 still counts once, so the
// wins and losses built from pairings are match counts, not individual
// games inside a match.
export const getPairings = async (tournament: Tournament) => {
  const response = await fetchLimitless(`/tournaments/${tournament.id}/pairings`);
  if (!Array.isArray(response)) throw new LimitlessError("pairings response was not an array");
  const entries: unknown[] = response;
  return entries.flatMap((pairing) => {
    if (!isPairing(pairing) || pairing.winner === "") return [];
    return [
      {
        winner: `${tournament.id}-${pairing.winner}`,
        loser: `${tournament.id}-${
          pairing.player1 === pairing.winner ? pairing.player2 : pairing.player1
        }`,
      },
    ];
  });
};
