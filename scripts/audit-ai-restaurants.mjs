import fs from "node:fs";

const restaurants = JSON.parse(
  fs.readFileSync("data/restaurants.json", "utf8")
);

console.log(JSON.stringify(restaurants.slice(0, 3), null, 2));
