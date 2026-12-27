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
      .select("name,image_url")
      .range(offset, offset + 999);

    if (error) throw error;
    rows.push(...data);

    if (data.length < 1000) break;
    offset += 1000;
  }

  const groups = new Map();

  for (const dish of rows) {
    const base = dish.name.replace(/\s+\d+$/, "").trim();

    if (!groups.has(base)) {
      groups.set(base, {
        dish: base,
        count: 0,
        images: new Set()
      });
    }

    const item = groups.get(base);
    item.count++;

    if (dish.image_url) {
      item.images.add(dish.image_url.split("/").pop());
    }
  }

  const report = [...groups.values()].map(x => ({
    Dish: x.dish,
    Records: x.count,
    Images: [...x.images].join(", ")
  }));

  console.table(report);

  console.log("BASE DISH TYPES:", report.length);

  console.log("NO DATABASE CHANGES");
}

main().catch(e => {
  console.error(e.message);
  process.exitCode = 1;
});
