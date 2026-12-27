
import fs from "node:fs";

const dishes = JSON.parse(
  fs.readFileSync("data/dishes.json", "utf8")
);

const groups = new Map();

for (const dish of dishes) {
  const baseName = dish.name.replace(/\s+\d+$/, "").trim();

  if (!groups.has(baseName)) {
    groups.set(baseName, {
      dish: baseName,
      count: 0,
      cuisines: new Set(),
      categories: new Set(),
      images: new Set()
    });
  }

  const item = groups.get(baseName);
  item.count++;

  if (dish.cuisine) item.cuisines.add(dish.cuisine);
  if (dish.category) item.categories.add(dish.category);
  if (dish.image_url) item.images.add(dish.image_url);
}

const report = [...groups.values()].map(x => ({
  Dish: x.dish,
  Count: x.count,
  Cuisines: [...x.cuisines].join(", "),
  Categories: [...x.categories].join(", "),
  ExistingImages: x.images.size
}));

console.log("TOTAL DISH RECORDS:", dishes.length);
console.log("UNIQUE DISH TYPES:", report.length);
console.log("DISH IMAGE MAPPING PREVIEW");
console.table(report);

fs.writeFileSync(
  "dish-image-plan-preview.json",
  JSON.stringify(report, null, 2)
);

console.log("Preview saved: dish-image-plan-preview.json");
console.log("NO DATABASE CHANGES");
