import "server-only";

import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60;

function getBucketKey(request: NextRequest, adminEmail: string): string {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET is not configured correctly");
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");

  // On Vercel, x-forwarded-for contains the originating client IP.
  const clientIp =
    forwardedFor?.split(",")[0]?.trim() ||
    realIp?.trim() ||
    "unknown";

  return createHmac("sha256", secret)
    .update(`twiggy-admin-login:${clientIp}:${adminEmail}`)
    .digest("hex");
}

type RateLimitRow = {
  attempt_count: number;
  blocked_until: string | null;
};

async function callRateLimit(
  bucketKey: string,
  increment: boolean
): Promise<RateLimitRow> {
  const { data, error } = await supabaseAdmin.rpc(
    "record_admin_login_attempt",
    {
      p_bucket_key: bucketKey,
      p_increment: increment,
      p_max_attempts: MAX_ATTEMPTS,
      p_window_seconds: WINDOW_SECONDS,
    }
  );

  if (error) {
    console.error("Admin rate-limit database error:", error.message);
    throw new Error("Admin login rate limiter unavailable");
  }

  const rows = Array.isArray(data) ? data as RateLimitRow[] : [];
  return rows[0] ?? { attempt_count: 0, blocked_until: null };
}

export async function getAdminLoginLimit(
  request: NextRequest,
  adminEmail: string
) {
  const bucketKey = getBucketKey(request, adminEmail);
  const row = await callRateLimit(bucketKey, false);

  const blockedUntil = row.blocked_until
    ? new Date(row.blocked_until)
    : null;

  return {
    bucketKey,
    blocked: Boolean(
      blockedUntil &&
      Number.isFinite(blockedUntil.getTime()) &&
      blockedUntil.getTime() > Date.now()
    ),
    retryAfterSeconds: blockedUntil
      ? Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000))
      : 0,
  };
}

export async function recordFailedAdminLogin(bucketKey: string) {
  return callRateLimit(bucketKey, true);
}

export async function clearAdminLoginAttempts(bucketKey: string) {
  const { error } = await supabaseAdmin
    .from("admin_login_attempts")
    .delete()
    .eq("bucket_key", bucketKey);

  if (error) {
    console.error("Unable to reset admin login attempts:", error.message);
    throw new Error("Unable to reset admin login attempts");
  }
}