const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

if (!url || !key) {
  throw new Error("Supabase environment variables missing");
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`
};

async function fetchAll(table, select) {
  let rows = [];
  let offset = 0;

  while (true) {
    const response = await fetch(
      `${url}/rest/v1/${table}?select=${select}&limit=1000&offset=${offset}`,
      { headers }
    );

    if (!response.ok) {
      throw new Error(await response.text());
    }

    const batch = await response.json();
    rows.push(...batch);

    if (batch.length < 1000) break;
    offset += 1000;
  }

  return rows;
}

const dishes = await fetchAll(
  "dishes",
  "id,name,restaurant_id,image_url"
);

const storageResponse = await fetch(
  `${url}/storage/v1/object/list/dish-images`,
  {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      prefix: "",
      limit: 1000,
      offset: 0
    })
  }
);

if (!storageResponse.ok) {
  throw new Error(await storageResponse.text());
}

const storage = await storageResponse.json();

const storageNames = new Set(
  storage
    .filter(x => /\.(jpg|jpeg|png|webp)$/i.test(x.name))
    .map(x => x.name)
);

const getFilename = value => {
  if (!value) return null;
  try {
    return decodeURIComponent(
      new URL(value).pathname.split("/").pop()
    );
  } catch {
    return null;
  }
};

const mapped = dishes.map(d => ({
  name: d.name,
  filename: getFilename(d.image_url)
}));

const missingUrls = mapped.filter(x => !x.filename);
const missingFiles = mapped.filter(
  x => x.filename && !storageNames.has(x.filename)
);

const groups = {};

for (const item of mapped) {
  if (item.filename) {
    groups[item.filename] = (groups[item.filename] || 0) + 1;
  }
}

console.log("\n--- COMPLETE DISH IMAGE MAPPING AUDIT ---");
console.log("Total dishes:", dishes.length);
console.log("Dishes with image URL:", mapped.length - missingUrls.length);
console.log("Dishes without image URL:", missingUrls.length);
console.log("Unique referenced image filenames:", Object.keys(groups).length);
console.log("Storage image files:", storageNames.size);
console.log("Missing storage image mappings:", missingFiles.length);

console.log("\n--- IMAGE USAGE COUNTS ---");

for (const [filename, count] of Object.entries(groups).sort()) {
  console.log(`${filename}: ${count} dishes`);
}

console.log("\n--- MISSING IMAGE URLS ---");
console.log(missingUrls.slice(0, 30));

console.log("\n--- STORAGE FILES NOT FOUND ---");
console.log(missingFiles.slice(0, 30));

console.log("\n--- AUDIT COMPLETE: NO DATABASE CHANGES ---");
