
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const SEED_MODE = process.argv.includes("--seed");
const BATCH_SIZE = 500;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Supabase environment variables are missing.");
}

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const restaurants = JSON.parse(
  fs.readFileSync("data/restaurants.json", "utf8")
);

const dishes = JSON.parse(
  fs.readFileSync("data/dishes.json", "utf8")
);

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeSlug(restaurant) {
  return `${slugify(restaurant.name)}-${restaurant.id}`;
}

function chunks(items, size) {
  const result = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

async function getAllRows(table, columns) {
  const allRows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(offset, offset + 999);

    if (error) {
      throw new Error(`${table} fetch failed: ${error.message}`);
    }

    allRows.push(...data);

    if (data.length < 1000) break;
    offset += 1000;
  }

  return allRows;
}

async function main() {
  console.log("Twiggy Genie dataset seeding");
  console.log("----------------------------");
  console.log(`Dataset restaurants: ${restaurants.length}`);
  console.log(`Dataset dishes: ${dishes.length}`);
  console.log(`Mode: ${SEED_MODE ? "LIVE SEED" : "DRY RUN"}`);

  if (restaurants.length !== 120 || dishes.length !== 3000) {
    throw new Error("Dataset count validation failed.");
  }

  // Read existing restaurants.
  let existingRestaurants = await getAllRows(
    "restaurants",
    "id,name,slug"
  );

  const existingSlugSet = new Set(
    existingRestaurants.map((r) => r.slug)
  );

  const restaurantRows = restaurants.map((r) => ({
    name: r.name,
    slug: makeSlug(r),
    description: `${r.cuisine} restaurant in ${r.city}.`,
    cuisine: r.cuisine,
    address: r.address,
    city: r.city,
    rating: r.rating,
    is_active: r.is_active ?? true,
  }));

  const missingRestaurants = restaurantRows.filter(
    (r) => !existingSlugSet.has(r.slug)
  );

  console.log(`Existing restaurants: ${existingRestaurants.length}`);
  console.log(`New restaurants: ${missingRestaurants.length}`);

  if (SEED_MODE) {
    for (const batch of chunks(missingRestaurants, 100)) {
      const { error } = await supabase
        .from("restaurants")
        .insert(batch);

      if (error) {
        throw new Error(
          `Restaurant insert failed: ${error.message}`
        );
      }
    }
  }

  // Fetch again to obtain the actual Supabase UUIDs.
  existingRestaurants = await getAllRows(
    "restaurants",
    "id,name,slug"
  );

  const restaurantIdMap = new Map(
    existingRestaurants.map((r) => [r.slug, r.id])
  );

  const sourceRestaurantMap = new Map();

  for (const r of restaurants) {
    const dbId = restaurantIdMap.get(makeSlug(r));

    if (dbId) {
      sourceRestaurantMap.set(r.id, dbId);
    }
  }

  const unmappedRestaurants = restaurants.filter(
    (r) => !sourceRestaurantMap.has(r.id)
  );

  if (SEED_MODE && unmappedRestaurants.length > 0) {
    throw new Error("Some restaurants could not be mapped to UUIDs.");
  }

  // Read existing dishes for duplicate protection.
  const existingDishes = await getAllRows(
    "dishes",
    "restaurant_id,name"
  );

  const existingDishKeys = new Set(
    existingDishes.map(
      (d) => `${d.restaurant_id}::${d.name.toLowerCase()}`
    )
  );

  const pendingKeys = new Set();

  const dishRows = [];

  for (const dish of dishes) {
    const dbRestaurantId = sourceRestaurantMap.get(
      dish.restaurant_id
    );

    if (!dbRestaurantId) {
      if (!SEED_MODE) {
        dishRows.push(dish);
      }
      continue;
    }

    const key = `${dbRestaurantId}::${dish.name.toLowerCase()}`;

    if (existingDishKeys.has(key) || pendingKeys.has(key)) {
      continue;
    }

    pendingKeys.add(key);

    dishRows.push({
      restaurant_id: dbRestaurantId,
      name: dish.name,
      description: dish.description ?? null,
      category: dish.category,
      cuisine: dish.cuisine,
      price: dish.price,
      is_veg: dish.is_veg,
      preparation_time_minutes: dish.preparation_time ?? 20,
      is_available: dish.is_available ?? true,
    });
  }

  console.log(`Existing dishes: ${existingDishes.length}`);
  console.log(`New dishes planned: ${dishRows.length}`);

  if (!SEED_MODE) {
    console.log("\nDRY RUN complete. No database rows were changed.");
    console.log("Review the counts before running with --seed.");
    return;
  }

  for (const batch of chunks(dishRows, BATCH_SIZE)) {
    const { error } = await supabase
      .from("dishes")
      .insert(batch);

    if (error) {
      throw new Error(`Dish insert failed: ${error.message}`);
    }

    console.log(`Inserted dish batch: ${batch.length}`);
  }

  console.log("\nDataset seeding completed successfully!");

  const { count: restaurantCount, error: restaurantCountError } =
    await supabase
      .from("restaurants")
      .select("*", { count: "exact", head: true });

  const { count: dishCount, error: dishCountError } =
    await supabase
      .from("dishes")
      .select("*", { count: "exact", head: true });

  if (restaurantCountError || dishCountError) {
    console.log("Seed completed, but final count verification failed.");
  } else {
    console.log(`Total restaurants in database: ${restaurantCount}`);
    console.log(`Total dishes in database: ${dishCount}`);
  }
}

main().catch((error) => {
  console.error("\nSEED ERROR:", error.message);
  process.exitCode = 1;
});
