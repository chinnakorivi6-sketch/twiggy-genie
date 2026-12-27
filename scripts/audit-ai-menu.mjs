import fs from "node:fs";

const dishes = JSON.parse(
  fs.readFileSync("data/dishes.json", "utf8")
);

console.log("\n--- FIRST 5 DISH RECORDS ---");
console.log(JSON.stringify(dishes.slice(0, 5), null, 2));

console.log("\n--- CUISINE COUNTS ---");
const cuisines = {};

for (const d of dishes) {
  const c = d.cuisine || "MISSING";
  cuisines[c] = (cuisines[c] || 0) + 1;
}

console.table(cuisines);

console.log("\n--- CATEGORY COUNTS ---");
const categories = {};

for (const d of dishes) {
  const c = d.category || "MISSING";
  categories[c] = (categories[c] || 0) + 1;
}

console.table(categories);

console.log("\n--- BIRYANI DISHES ---");
console.log(
  dishes
    .filter(d => /biryani/i.test(d.name || ""))
    .slice(0, 15)
    .map(d => ({
      name: d.name,
      cuisine: d.cuisine,
      category: d.category,
      restaurant_id: d.restaurant_id,
      price: d.price
    }))
);

console.log("\n--- RESTAURANT FIELD CHECK ---");
console.log(
  "Dish restaurant_id present:",
  dishes.filter(d => d.restaurant_id).length
);

console.log("\n--- FIELD AVAILABILITY ---");
for (const field of [
  "name",
  "restaurant_id",
  "cuisine",
  "category",
  "price",
  "is_veg",
  "is_available"
]) {
  console.log(
    field + ":",
    dishes.filter(d => d[field] !== undefined && d[field] !== null).length
  );
}
