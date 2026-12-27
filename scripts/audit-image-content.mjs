const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

if (!url || !key) {
  throw new Error("Supabase environment variables missing.");
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`
};

let dishes = [];

for (let offset = 0; offset < 3000; offset += 1000) {
  const response = await fetch(
    `${url}/rest/v1/dishes?select=name,image_url,cuisine,category&limit=1000&offset=${offset}`,
    { headers }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const batch = await response.json();
  dishes.push(...batch);
  console.log(`Fetched ${dishes.length}/3000`);
}

const groups = {};

for (const dish of dishes) {
  if (!dish.image_url) continue;

  const filename = decodeURIComponent(
    new URL(dish.image_url).pathname.split("/").pop()
  );

  groups[filename] ??= [];
  groups[filename].push(dish);
}

console.log("\n--- COMPLETE IMAGE CONTENT AUDIT ---");

for (const [filename, rows] of Object.entries(groups).sort()) {
  console.log(`\n--- ${filename} (${rows.length} dishes) ---`);

  const uniqueNames = [...new Set(rows.map(x => x.name))];

  for (const name of uniqueNames) {
    const sample = rows.find(x => x.name === name);
    console.log(`${name} | ${sample.cuisine} | ${sample.category}`);
  }
}

console.log("\nTOTAL DISHES:", dishes.length);
console.log("UNIQUE IMAGES:", Object.keys(groups).length);
console.log("\n--- READ ONLY AUDIT COMPLETE ---");
