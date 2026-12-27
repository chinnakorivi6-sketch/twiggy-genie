import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_DURATION,
  createAdminToken,
} from "@/lib/adminAuth";
import {
  clearAdminLoginAttempts,
  getAdminLoginLimit,
  recordFailedAdminLogin,
} from "@/lib/adminLoginRateLimit";

export async function POST(request: NextRequest) {
  try {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      return NextResponse.json(
        {
          success: false,
          error: "Admin credentials are not configured",
        },
        { status: 500 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request body" },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "Invalid request body" },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;

    const email =
      typeof input.email === "string" && input.email.length <= 254
        ? input.email.trim().toLowerCase()
        : "";

    const password =
      typeof input.password === "string" && input.password.length <= 1024
        ? input.password
        : "";

    const limit = await getAdminLoginLimit(request, adminEmail);

    if (limit.blocked) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many failed login attempts. Try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds),
          },
        }
      );
    }

    if (email !== adminEmail || password !== adminPassword) {
      await recordFailedAdminLogin(limit.bucketKey);

      return NextResponse.json(
        {
          success: false,
          error: "Invalid email or password",
        },
        { status: 401 }
      );
    }

    // Reset previous failures after successful authentication.
    await clearAdminLoginAttempts(limit.bucketKey);

    const token = createAdminToken();

    const response = NextResponse.json({
      success: true,
      message: "Admin login successful",
    });

    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_DURATION,
    });

    return response;
  } catch (error) {
    console.error("Admin login error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to process admin login",
      },
      { status: 503 }
    );
  }
}