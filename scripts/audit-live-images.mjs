import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

const all = [];
const pageSize = 1000;

for (let start = 0; ; start += pageSize) {
  const { data, error } = await db
    .from("dishes")
    .select("id,name,restaurant_id,image_url")
    .range(start, start + pageSize - 1);

  if (error) throw error;

  all.push(...data);

  console.log(`Fetched: ${all.length}`);

  if (data.length < pageSize) break;
}

const images = all.filter(d => d.image_url);
const unique = [...new Set(images.map(d => d.image_url))];

console.log("\n--- COMPLETE IMAGE AUDIT ---");
console.log("Total database dishes:", all.length);
console.log("Dishes with images:", images.length);
console.log("Dishes without images:", all.length - images.length);
console.log("Unique image URLs:", unique.length);

console.log("\n--- IMAGE URL DISTRIBUTION ---");

for (const url of unique) {
  console.log(
    images.filter(d => d.image_url === url).length,
    "dishes =>",
    url.split("/").pop()
  );
}

console.log("\n--- COMPLETE AUDIT FINISHED ---");
