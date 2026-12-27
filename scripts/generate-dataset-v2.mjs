import fs from "node:fs";
import path from "node:path";

const cuisines = [
  "Indian", "South Indian", "North Indian", "Chinese",
  "Italian", "Continental", "Biryani", "Fast Food",
  "Andhra", "Hyderabadi"
];

const cities = [
  "Hyderabad", "Bengaluru", "Chennai", "Mumbai", "Delhi",
  "Kurnool", "Vijayawada", "Visakhapatnam", "Pune", "Kolkata"
];

const prefixes = [
  "Royal", "Spicy", "Golden", "Urban", "Classic",
  "Grand", "Foodie", "Tasty", "Magic", "Premium",
  "Desi", "Street", "Happy", "Delight", "Heritage"
];

const types = [
  "Kitchen", "Restaurant", "Bistro", "Cafe", "Foods",
  "Dhaba", "Express", "House", "Corner", "Palace"
];

const veg = [
  "Paneer Butter Masala", "Masala Dosa", "Veg Fried Rice",
  "Gobi Manchurian", "Dal Tadka", "Butter Naan",
  "Veg Pulao", "Mushroom Curry", "Chole Bhature",
  "Palak Paneer", "Kadai Paneer", "Malai Kofta",
  "Aloo Gobi", "Veg Hakka Noodles", "Jeera Rice"
];

const nonVeg = [
  "Chicken Biryani", "Chicken 65", "Butter Chicken",
  "Chicken Fried Rice", "Mutton Biryani", "Chicken Tikka",
  "Fish Fry", "Egg Curry", "Chicken Kebab",
  "Pepper Chicken", "Chicken Curry", "Mutton Curry",
  "Fish Biryani", "Prawn Masala", "Chicken Lollipop"
];

const styles = [
  "Classic", "Traditional", "Homestyle",
  "Chef Special", "Spicy"
];

const cuisineStyles = {
  "Indian": "Indian",
  "South Indian": "South Indian",
  "North Indian": "North Indian",
  "Chinese": "Chinese",
  "Italian": "Italian",
  "Continental": "Continental",
  "Biryani": "Biryani House",
  "Fast Food": "Street Style",
  "Andhra": "Andhra",
  "Hyderabadi": "Hyderabadi"
};

function makeNames(cuisine, dishes) {
  return styles.flatMap(style =>
    dishes.map(dish =>
      `${cuisineStyles[cuisine]} ${style} ${dish}`
    )
  );
}

const restaurants = [];
const dishes = [];

for (let i = 0; i < 120; i++) {
  const cuisine = cuisines[i % 10];
  const city = cities[i % 10];

  restaurants.push({
    id: `rest-${String(i + 1).padStart(3, "0")}`,
    name: `${prefixes[i % 15]} ${types[i % 10]} ${i + 1}`,
    cuisine,
    city,
    address: `${city}, India`,
    rating: Number((3.5 + (i % 15) / 10).toFixed(1)),
    delivery_time: 20 + (i % 35),
    price_for_two: 150 + (i % 10) * 50,
    is_veg: i % 3 === 0,
    is_active: true
  });
}

for (let c = 0; c < 10; c++) {
  const cuisine = cuisines[c];

  const vegNames = makeNames(cuisine, veg);
  const nonVegNames = makeNames(cuisine, nonVeg);

  let vegIndex = 0;
  let nonVegIndex = 0;

  const cuisineRestaurants = restaurants.filter(
    r => r.cuisine === cuisine
  );

  for (let r = 0; r < cuisineRestaurants.length; r++) {
    const restaurant = cuisineRestaurants[r];

    // Six restaurants receive 13 veg dishes;
    // six receive 12, maintaining exact 1500/1500 balance.
    const vegCount = r < 6 ? 13 : 12;
    const nonVegCount = 25 - vegCount;

    for (let j = 0; j < vegCount; j++) {
      const name = vegNames[vegIndex % 75];
      vegIndex++;

      dishes.push({
        id: `dish-${String(dishes.length + 1).padStart(4, "0")}`,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        name,
        description: `${name}, freshly prepared with authentic ${cuisine} flavours.`,
        price: 80 + (dishes.length % 20) * 15,
        category: "Vegetarian",
        is_veg: true,
        cuisine,
        is_available: true,
        rating: Number((3.5 + (dishes.length % 15) / 10).toFixed(1)),
        preparation_time: 10 + (dishes.length % 25)
      });
    }

    for (let j = 0; j < nonVegCount; j++) {
      const name = nonVegNames[nonVegIndex % 75];
      nonVegIndex++;

      dishes.push({
        id: `dish-${String(dishes.length + 1).padStart(4, "0")}`,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        name,
        description: `${name}, freshly prepared with authentic ${cuisine} flavours.`,
        price: 80 + (dishes.length % 20) * 15,
        category: "Non-Vegetarian",
        is_veg: false,
        cuisine,
        is_available: true,
        rating: Number((3.5 + (dishes.length % 15) / 10).toFixed(1)),
        preparation_time: 10 + (dishes.length % 25)
      });
    }
  }
}

const outputDir = path.join(process.cwd(), "data", "preview-v2");
fs.mkdirSync(outputDir, { recursive: true });

fs.writeFileSync(
  path.join(outputDir, "restaurants.json"),
  JSON.stringify(restaurants, null, 2)
);

fs.writeFileSync(
  path.join(outputDir, "dishes.json"),
  JSON.stringify(dishes, null, 2)
);

const uniqueNames = new Set(dishes.map(d => d.name));
const vegCount = dishes.filter(d => d.is_veg).length;
const nonVegCount = dishes.filter(d => !d.is_veg).length;

const duplicateGroups = [...new Set(dishes.map(d => d.name))]
  .map(name => dishes.filter(d => d.name === name).length);

const restaurantCounts = restaurants.map(r =>
  dishes.filter(d => d.restaurant_id === r.id).length
);

const cuisineCounts = cuisines.map(c => ({
  cuisine: c,
  count: dishes.filter(d => d.cuisine === c).length
}));

const passed =
  restaurants.length === 120 &&
  dishes.length === 3000 &&
  vegCount === 1500 &&
  nonVegCount === 1500 &&
  uniqueNames.size === 1500 &&
  restaurantCounts.every(n => n === 25) &&
  cuisineCounts.every(c => c.count === 300) &&
  duplicateGroups.every(n => n === 2);

console.log("\n--- GENERATOR V2 VALIDATION ---");
console.log("Restaurants:", restaurants.length);
console.log("Dishes:", dishes.length);
console.log("Vegetarian:", vegCount);
console.log("Non-Vegetarian:", nonVegCount);
console.log("Unique dish names:", uniqueNames.size);
console.log("Every dish name appears exactly twice:", duplicateGroups.every(n => n === 2));
console.log("Every restaurant has 25 dishes:", restaurantCounts.every(n => n === 25));
console.log("\nCuisine distribution:", cuisineCounts);

console.log("\nRESULT:", passed ? "ALL CHECKS PASSED" : "VALIDATION FAILED");
console.log("Preview directory: data/preview-v2");

if (!passed) process.exitCode = 1;
