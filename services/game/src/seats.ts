/**
 * Personal links: a token for each invited address. It is worked out from the address with the key
 * of the session, so the same person gets the same link again and nothing has to be kept: neither
 * who was invited nor which tokens there are. Without the key nobody can make one, tell an address
 * from it or get at the key.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { SEAT_TOKEN } from "@couch-crawl/protocol";

/** Of either half; without a remainder in base64url, so that each token has one spelling. */
const HALF_BYTES = 15;
const HALF_LENGTH = 20;

const half = (key: string, purpose: string, code: string, text: string): string =>
  createHmac("sha256", key)
    .update(`${purpose}\n${code}\n${text}`)
    .digest()
    .subarray(0, HALF_BYTES)
    .toString("base64url");

/** `address` as entered; capital letters make no difference. */
export function seatToken(key: string, code: string, address: string): string {
  const id = half(key, "seat", code, address.toLowerCase());
  return id + half(key, "seal", code, id);
}

/** Whether the token was made with this key for this session. */
export function isSeatToken(key: string, code: string, token: string): boolean {
  if (!SEAT_TOKEN.test(token)) return false;
  const seal = half(key, "seal", code, token.slice(0, HALF_LENGTH));
  return timingSafeEqual(Buffer.from(token.slice(HALF_LENGTH)), Buffer.from(seal));
}
