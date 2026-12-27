import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";


export async function GET() {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      return NextResponse.json(
        { success: false, error: "Database configuration unavailable" },
        { status: 503 }
      );
    }

    const db = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const [restaurants, dishes] = await Promise.all([
      db.from("restaurants").select("id", {
        count: "exact",
        head: true,
      }),
      db.from("dishes").select("id", {
        count: "exact",
        head: true,
      }),
    ]);

    if (restaurants.error || dishes.error) {
      return NextResponse.json(
        { success: false, error: "Database verification failed" },
        { status: 503 }
      );
    }

    const restaurantCount = restaurants.count ?? 0;
    const dishCount = dishes.count ?? 0;

    const passed =
      restaurantCount === 120 &&
      dishCount === 3000;

    return NextResponse.json(
      {
        success: passed,
        project: "Twiggy Genie",
        evaluation: {
          database: "connected",
          restaurants: restaurantCount,
          dishes: dishCount,
          expectedRestaurants: 120,
          expectedDishes: 3000,
          datasetVerified: passed,
        },
        timestamp: new Date().toISOString(),
      },
      {
        status: passed ? 200 : 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Evaluation failed" },
      { status: 500 }
    );
  }
}