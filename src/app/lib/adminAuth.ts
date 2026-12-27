import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "twiggy_admin_session";
export const ADMIN_SESSION_DURATION = 12 * 60 * 60;

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters");
  }

  return secret;
}

function createSignature(expiry: string) {
  return createHmac("sha256", getSecret())
    .update(`twiggy-admin:${expiry}`)
    .digest("hex");
}

function safeCompare(a: string, b: string) {
  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return (
    first.length === second.length &&
    timingSafeEqual(first, second)
  );
}

export function verifyAdminToken(token: string | undefined) {
  try {
    if (!token) return false;

    const [expiry, signature] = token.split(".");

    if (!expiry || !signature) return false;

    const expiryNumber = Number(expiry);

    if (
      !Number.isSafeInteger(expiryNumber) ||
      expiryNumber <= Math.floor(Date.now() / 1000)
    ) {
      return false;
    }

    return safeCompare(signature, createSignature(expiry));
  } catch {
    return false;
  }
}

export function createAdminToken() {
  const expiry = String(
    Math.floor(Date.now() / 1000) + ADMIN_SESSION_DURATION
  );

  return `${expiry}.${createSignature(expiry)}`;
}

export async function isAdminAuthenticated() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  return verifyAdminToken(token);
}