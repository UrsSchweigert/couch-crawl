/**
 * What this browser keeps from its sign-ins, also after signing out: a proof for each address that
 * it has signed in before. With it others cannot use up the codes of whoever signs in here. A proof
 * begins with a sign for its address, not with the address; it signs nobody in.
 */
const KNOWN_KEY = "cc.account.known";
/** As many as the service reads. */
const MAX_KNOWN = 5;

type Kept = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const addressOf = (proof: string): string => proof.split(".")[0]!;

export function knownProofs(storage: Kept = localStorage): string[] {
  try {
    const kept: unknown = JSON.parse(storage.getItem(KNOWN_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

/** In the place of an older one for the same address. */
export function keepProof(proof: string, storage: Kept = localStorage): void {
  const others = knownProofs(storage).filter((kept) => addressOf(kept) !== addressOf(proof));
  storage.setItem(KNOWN_KEY, JSON.stringify([proof, ...others].slice(0, MAX_KNOWN)));
}

/** For whoever has signed in before there were proofs. */
export function keepMissingProof(proof: string, storage: Kept = localStorage): void {
  if (!knownProofs(storage).some((kept) => addressOf(kept) === addressOf(proof))) {
    keepProof(proof, storage);
  }
}

/** The account is gone. */
export function dropProof(proof: string, storage: Kept = localStorage): void {
  const others = knownProofs(storage).filter((kept) => addressOf(kept) !== addressOf(proof));
  if (others.length) storage.setItem(KNOWN_KEY, JSON.stringify(others));
  else storage.removeItem(KNOWN_KEY);
}
