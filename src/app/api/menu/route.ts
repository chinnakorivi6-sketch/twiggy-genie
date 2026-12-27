
import { supabaseAdmin } from "@/lib/supabaseAdmin";


async function getAllRestaurants() {
  const rows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabaseAdmin
      .from("restaurants")
      .select(
        "id,name,slug,description,cuisine,address,city,state,rating,is_active"
      )
      .eq("is_active", true)
      .order("id")
      .range(offset, offset + 999);

    if (error) {
      throw new Error(`Restaurants fetch failed: ${error.message}`);
    }

    rows.push(...(data || []));

    if (!data || data.length < 1000) break;
    offset += 1000;
  }

  return rows;
}

async function getAllDishes() {
  const rows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabaseAdmin
      .from("dishes")
      .select(
        "id,restaurant_id,name,description,category,cuisine,price,is_veg,ingredients,preparation_time_minutes,popularity,is_available,image_url"
      )
      .eq("is_available", true)
      .order("id")
      .range(offset, offset + 999);

    if (error) {
      throw new Error(`Dishes fetch failed: ${error.message}`);
    }

    rows.push(...(data || []));

    if (!data || data.length < 1000) break;
    offset += 1000;
  }

  return rows;
}

export async function GET() {
  try {
    const [restaurants, dishes] = await Promise.all([
      getAllRestaurants(),
      getAllDishes(),
    ]);

    return Response.json({
      success: true,
      restaurants,
      dishes,
      counts: {
        restaurants: restaurants.length,
        dishes: dishes.length,
      },
    });
  } catch (error) {
    console.error("Menu API error:", error);

    return Response.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to load menu",
      },
      { status: 500 }
    );
  }
}
