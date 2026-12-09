import { createHmac } from "node:crypto";

export function rateLimitKey(value: string) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("RATE_LIMIT_SECRET must contain at least 32 characters");
  }
  return createHmac("sha256", secret).update(value).digest("hex");
}
