import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

async function main() {
  let rows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await db
      .from("dishes")
      .select("id,name,image_url")
      .range(offset, offset + 999);

    if (error) throw error;

    rows.push(...data);

    if (data.length < 1000) break;
    offset += 1000;
  }

  const names = new Set(rows.map(x => x.name));
  const images = new Set(rows.map(x => x.image_url).filter(Boolean));

  console.log("\n--- LIVE DATABASE AUDIT ---");
  console.log("LIVE DISH RECORDS:", rows.length);
  console.log("UNIQUE DISH NAMES:", names.size);
  console.log("UNIQUE IMAGE URLS:", images.size);
  console.log("MISSING IMAGES:", rows.filter(x => !x.image_url).length);

  console.log("\n--- SAMPLE DISHES ---");

  console.table(rows.slice(0, 20).map(x => ({
    name: x.name,
    image: x.image_url
  })));

  console.log("\nAUDIT COMPLETE - NO DATABASE CHANGES");
}

main().catch(error => {
  console.error("AUDIT ERROR:", error.message);
  process.exitCode = 1;
});
