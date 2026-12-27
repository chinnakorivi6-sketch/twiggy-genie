import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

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

const dbRestaurants = await getAll(
  "restaurants", "id,name,slug"
);
const dbDishes = await getAll(
  "dishes", "id,restaurant_id,name,cuisine,category,is_veg"
);

const restaurantBySlug = new Map(
  dbRestaurants.map(r => [r.slug, r])
);

const sourceToDb = new Map();
for (const r of restaurants) {
  const slug = `${r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${r.id}`;
  const db = restaurantBySlug.get(slug);
  if (db) sourceToDb.set(r.id, db.id);
}

const sourceCounts = new Map();
for (const d of sourceDishes) {
  sourceCounts.set(
    d.restaurant_id,
    (sourceCounts.get(d.restaurant_id) || 0) + 1
  );
}

const dbCounts = new Map();
for (const d of dbDishes) {
  dbCounts.set(
    d.restaurant_id,
    (dbCounts.get(d.restaurant_id) || 0) + 1
  );
}

console.log("\n========== DATABASE MAPPING AUDIT ==========");
console.log("Source restaurants:", restaurants.length);
console.log("Database restaurants:", dbRestaurants.length);
console.log("Mapped source restaurants:", sourceToDb.size);
console.log("Source dishes:", sourceDishes.length);
console.log("Database dishes:", dbDishes.length);

const mismatches = [];
for (const r of restaurants) {
  const dbId = sourceToDb.get(r.id);
  const sourceCount = sourceCounts.get(r.id) || 0;
  const dbCount = dbId ? (dbCounts.get(dbId) || 0) : 0;

  if (!dbId || sourceCount !== dbCount) {
    mismatches.push({
      source: r.id,
      restaurant: r.name,
      mapped: Boolean(dbId),
      sourceCount,
      dbCount
    });
  }
}

console.log("\nRestaurant count mismatches:", mismatches.length);
console.table(mismatches.slice(0, 30));

const firstSource = restaurants[0];
const firstDbId = sourceToDb.get(firstSource.id);
const firstDbRows = dbDishes
  .filter(d => d.restaurant_id === firstDbId)
  .sort((a, b) => a.name.localeCompare(b.name));
const firstSourceRows = sourceDishes.filter(
  d => d.restaurant_id === firstSource.id
);

console.log("\n--- FIRST RESTAURANT ---");
console.log("Source:", firstSource.id, firstSource.name);
console.log("Database UUID:", firstDbId);
console.log("\nSource dishes (dataset order):");
console.table(firstSourceRows.map(d => ({
  name: d.name, cuisine: d.cuisine,
  category: d.category, veg: d.is_veg
})));

console.log("\nExisting database dishes (alphabetical):");
console.table(firstDbRows.map(d => ({
  id: d.id, name: d.name, cuisine: d.cuisine,
  category: d.category, veg: d.is_veg
})));

console.log("\n========== AUDIT FINISHED — DATABASE UNCHANGED ==========");
