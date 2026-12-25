/**
 * Whether a webhook comes from Stripe. The header is `t=<seconds>,v1=<hex>[,v1=<hex>]`; what is
 * signed is `<t>.<the body as it came>`, with HMAC-SHA256 and the whole secret of the endpoint.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Stripe's own library takes the same five minutes. */
export const TOLERANCE_MS = 5 * 60_000;

export const sign = (body: string, secret: string, seconds: number): string =>
  createHmac("sha256", secret).update(`${seconds}.${body}`, "utf8").digest("hex");

export function isSigned(
  body: string,
  header: string | undefined,
  secrets: readonly string[],
  now: number,
): boolean {
  const parts = (header ?? "").slice(0, 2000).split(",");
  const values = (name: string): string[] =>
    parts.filter((part) => part.startsWith(`${name}=`)).map((part) => part.slice(name.length + 1));
  const [time = ""] = values("t");
  if (!/^\d{1,12}$/.test(time)) return false;
  // An old one may be a copy that somebody sends again; one from the future is none of Stripe's.
  if (Math.abs(now - Number(time) * 1000) > TOLERANCE_MS) return false;
  const given = values("v1")
    .filter((value) => /^[0-9a-f]{64}$/.test(value))
    .map((value) => Buffer.from(value, "hex"));
  return secrets.some((secret) => {
    if (!secret) return false;
    const right = Buffer.from(sign(body, secret, Number(time)), "hex");
    return given.some((one) => timingSafeEqual(one, right));
  });
}
