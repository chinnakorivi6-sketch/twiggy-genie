
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "twiggy_admin_session";

export const ADMIN_SESSION_DURATION = 12 * 60 * 60;

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters");
  }

  return secret;
}

function createSignature(expiry: number): string {
  return createHmac("sha256", getSecret())
    .update(`twiggy-admin:${expiry}`)
    .digest("hex");
}

export function createAdminToken(): string {
  const expiry =
    Math.floor(Date.now() / 1000) + ADMIN_SESSION_DURATION;

  const signature = createSignature(expiry);

  return `${expiry}.${signature}`;
}

export function verifyAdminToken(token: string): boolean {
  try {
    const parts = token.split(".");

    if (parts.length !== 2) return false;

    const [expiryText, signature] = parts;

    if (!/^\d+$/.test(expiryText)) return false;
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

    const expiry = Number(expiryText);

    if (!Number.isSafeInteger(expiry)) return false;
    if (expiry <= Math.floor(Date.now() / 1000)) return false;

    const expectedSignature = createSignature(expiry);

    const actualBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (actualBuffer.length !== expectedBuffer.length) return false;

    return timingSafeEqual(actualBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const cookieStore = await cookies();

    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

    if (!token) return false;

    return verifyAdminToken(token);
  } catch {
    return false;
  }
}
