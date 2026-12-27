import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const BATCH_SIZE = 250;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const restaurants = JSON.parse(
  fs.readFileSync("data/restaurants.json", "utf8")
);
const sourceDishes = JSON.parse(
  fs.readFileSync("data/dishes.json", "utf8")
);

function slugify(value) {
  return value.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeSlug(r) {
  return `${slugify(r.name)}-${r.id}`;
}

async function getAll(table, columns) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(offset, offset + 999);

    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function main() {
  console.log("========== TWIGGY GENIE RECONCILIATION ==========");
  console.log("Mode:", APPLY ? "LIVE UPDATE" : "DRY RUN");

  if (restaurants.length !== 120 || sourceDishes.length !== 3000) {
    throw new Error("Source dataset count validation failed.");
  }

  const dbRestaurants = await getAll(
    "restaurants", "id,name,slug"
  );
  const dbDishes = await getAll(
    "dishes",
    "id,restaurant_id,name,description,category,cuisine,price,is_veg,preparation_time_minutes,is_available"
  );

  if (dbRestaurants.length !== 120 || dbDishes.length !== 3000) {
    throw new Error(
      `Database counts unexpected: ${dbRestaurants.length} restaurants, ${dbDishes.length} dishes.`
    );
  }

  const dbBySlug = new Map(
    dbRestaurants.map(r => [r.slug, r])
  );

  const sourceToDb = new Map();
  for (const r of restaurants) {
    const db = dbBySlug.get(makeSlug(r));
    if (db) sourceToDb.set(r.id, db.id);
  }

  if (sourceToDb.size !== 120) {
    throw new Error(`Only ${sourceToDb.size}/120 restaurants mapped.`);
  }

  const sourceGroups = new Map();
  for (const dish of sourceDishes) {
    if (!sourceGroups.has(dish.restaurant_id)) {
      sourceGroups.set(dish.restaurant_id, []);
    }
    sourceGroups.get(dish.restaurant_id).push(dish);
  }

  const dbGroups = new Map();
  for (const dish of dbDishes) {
    if (!dbGroups.has(dish.restaurant_id)) {
      dbGroups.set(dish.restaurant_id, []);
    }
    dbGroups.get(dish.restaurant_id).push(dish);
  }

  const updates = [];

  for (const restaurant of restaurants) {
    const dbRestaurantId = sourceToDb.get(restaurant.id);
    const sourceRows = sourceGroups.get(restaurant.id) || [];
    const dbRows = (dbGroups.get(dbRestaurantId) || [])
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id));

    if (sourceRows.length !== 25 || dbRows.length !== 25) {
      throw new Error(
        `${restaurant.name}: source=${sourceRows.length}, database=${dbRows.length}. Aborting.`
      );
    }

    // Stable one-to-one pairing; retain every existing database UUID.
    sourceRows.forEach((source, index) => {
      const existing = dbRows[index];

      updates.push({
        id: existing.id,
        restaurant_id: dbRestaurantId,
        name: source.name,
        description: source.description ?? null,
        category: source.category,
        cuisine: source.cuisine,
        price: source.price,
        is_veg: source.is_veg,
        preparation_time_minutes: source.preparation_time ?? 20,
        is_available: source.is_available ?? true
      });
    });
  }

  if (updates.length !== 3000) {
    throw new Error(`Expected 3000 updates; planned ${updates.length}.`);
  }

  const uniqueIds = new Set(updates.map(d => d.id));
  if (uniqueIds.size !== 3000) {
    throw new Error("Duplicate database UUID detected. Aborting.");
  }

  console.log("Mapped restaurants:", sourceToDb.size);
  console.log("Existing dish rows:", dbDishes.length);
  console.log("Planned updates:", updates.length);
  console.log("New rows planned: 0");
  console.log("Delete operations: 0");

  console.log("\n--- SAMPLE PLANNED UPDATES ---");
  console.table(updates.slice(0, 15).map(d => ({
    id: d.id,
    name: d.name,
    cuisine: d.cuisine,
    category: d.category,
    veg: d.is_veg
  })));

  console.log("\n--- PLANNED CUISINE DISTRIBUTION ---");
  console.table(
    Object.entries(
      updates.reduce((acc, d) => {
        acc[d.cuisine] = (acc[d.cuisine] || 0) + 1;
        return acc;
      }, {})
    ).map(([cuisine, count]) => ({ cuisine, count }))
  );

  if (!APPLY) {
    console.log("\nDRY RUN COMPLETE. DATABASE UNCHANGED.");
    console.log("Review the sample and distribution before applying.");
    return;
  }

  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const batch = updates.slice(i, i + BATCH_SIZE);

    const { error } = await supabase
      .from("dishes")
      .upsert(batch, { onConflict: "id" });

    if (error) {
      throw new Error(
        `Update batch starting at ${i} failed: ${error.message}`
      );
    }

    console.log(`Updated ${Math.min(i + batch.length, updates.length)}/3000`);
  }

  const finalRestaurants = await getAll("restaurants", "id");
  const finalDishes = await getAll(
    "dishes", "id,restaurant_id,name,cuisine,category,is_veg"
  );

  const biryaniCount = finalDishes.filter(
    d => /biryani/i.test(d.name)
  ).length;

  console.log("\n========== POST-UPDATE VERIFICATION ==========");
  console.log("Restaurants:", finalRestaurants.length);
  console.log("Dishes:", finalDishes.length);
  console.log("Biryani dish names:", biryaniCount);

  if (
    finalRestaurants.length !== 120 ||
    finalDishes.length !== 3000 ||
    biryaniCount !== 600
  ) {
    throw new Error("Post-update verification did not match expected counts.");
  }

  console.log("SUCCESS: 120 restaurants, 3000 dishes, 600 Biryani names.");
}

main().catch(error => {
  console.error("\nRECONCILIATION ERROR:", error.message);
  process.exitCode = 1;
});
