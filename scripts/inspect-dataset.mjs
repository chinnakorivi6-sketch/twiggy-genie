import fs from "node:fs";

const dishes = JSON.parse(
  fs.readFileSync("data/dishes.json", "utf8")
);

console.log("\n=== DATASET JSON STRUCTURE ===");
console.log("Total records:", dishes.length);

console.log("\n=== FIRST DISH ===");
console.log(JSON.stringify(dishes[0], null, 2));

console.log("\n=== IMAGE FIELD COUNTS ===");
console.log("image_url:", dishes.filter(d => d.image_url).length);
console.log("imageUrl:", dishes.filter(d => d.imageUrl).length);

console.log("\n=== UNIQUE DISH NAMES ===");
console.log([...new Set(
  dishes.map(d => d.name.replace(/\s+\d+$/, "").trim())
)]);

console.log("\n=== CUISINE DISTRIBUTION ===");
console.log(
  Object.entries(
    dishes.reduce((a,d) => {
      a[d.cuisine] = (a[d.cuisine] || 0) + 1;
      return a;
    }, {})
  )
);
