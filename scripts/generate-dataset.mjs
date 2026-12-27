import fs from "node:fs";
import path from "node:path";

const outputDir = path.join(process.cwd(), "data");
fs.mkdirSync(outputDir, { recursive: true });

const cuisines = [
  "Indian",
  "South Indian",
  "North Indian",
  "Chinese",
  "Italian",
  "Continental",
  "Biryani",
  "Fast Food",
  "Andhra",
  "Hyderabadi",
];

const cities = [
  "Hyderabad",
  "Bengaluru",
  "Chennai",
  "Mumbai",
  "Delhi",
  "Kurnool",
  "Vijayawada",
  "Visakhapatnam",
  "Pune",
  "Kolkata",
];

const prefixes = [
  "Royal", "Spicy", "Golden", "Urban", "Classic",
  "Grand", "Foodie", "Tasty", "Magic", "Premium",
  "Desi", "Street", "Happy", "Delight", "Heritage",
];

const restaurantTypes = [
  "Kitchen", "Restaurant", "Bistro", "Cafe", "Foods",
  "Dhaba", "Express", "House", "Corner", "Palace",
];

const vegDishes = [
  { name: "Paneer Butter Masala", cuisine: "North Indian" },
  { name: "Veg Biryani", cuisine: "Biryani" },
  { name: "Masala Dosa", cuisine: "South Indian" },
  { name: "Veg Fried Rice", cuisine: "Chinese" },
  { name: "Gobi Manchurian", cuisine: "Chinese" },
  { name: "Dal Tadka", cuisine: "North Indian" },
  { name: "Butter Naan", cuisine: "North Indian" },
  { name: "Veg Pulao", cuisine: "Indian" },
  { name: "Mushroom Curry", cuisine: "Indian" },
  { name: "Chole Bhature", cuisine: "North Indian" },
];

const nonVegDishes = [
  { name: "Chicken Biryani", cuisine: "Biryani" },
  { name: "Chicken 65", cuisine: "Hyderabadi" },
  { name: "Butter Chicken", cuisine: "North Indian" },
  { name: "Chicken Fried Rice", cuisine: "Chinese" },
  { name: "Mutton Biryani", cuisine: "Biryani" },
  { name: "Chicken Tikka", cuisine: "North Indian" },
  { name: "Fish Fry", cuisine: "Andhra" },
  { name: "Egg Curry", cuisine: "Indian" },
  { name: "Chicken Kebab", cuisine: "Hyderabadi" },
  { name: "Pepper Chicken", cuisine: "Andhra" },
];

const restaurants = [];
const dishes = [];

for (let i = 0; i < 120; i++) {
  const city = cities[i % cities.length];
  const cuisine = cuisines[i % cuisines.length];

  restaurants.push({
    id: `rest-${String(i + 1).padStart(3, "0")}`,
    name: `${prefixes[i % prefixes.length]} ${restaurantTypes[i % restaurantTypes.length]} ${i + 1}`,
    cuisine,
    city,
    address: `${city}, India`,
    rating: Number((3.5 + (i % 15) / 10).toFixed(1)),
    delivery_time: 20 + (i % 35),
    price_for_two: 150 + (i % 10) * 50,
    is_veg: i % 3 === 0,
    is_active: true,
  });
}

let dishNumber = 0;

for (let restaurantIndex = 0; restaurantIndex < restaurants.length; restaurantIndex++) {
  const restaurant = restaurants[restaurantIndex];

  let vegIndex = 0;
  let nonVegIndex = 0;

  for (let slot = 0; slot < 25; slot++) {
    // Alternate categories. Across 120 restaurants this gives
    // exactly 1500 vegetarian and 1500 non-vegetarian dishes.
    const isVeg = (slot + restaurantIndex) % 2 === 0;

    const dishList = isVeg ? vegDishes : nonVegDishes;
    const categoryIndex = isVeg ? vegIndex++ : nonVegIndex++;

    const dishInfo = dishList[categoryIndex % dishList.length];
    const variant = Math.floor(categoryIndex / dishList.length) + 1;

    dishNumber++;

    dishes.push({
      id: `dish-${String(dishNumber).padStart(4, "0")}`,
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      name: `${dishInfo.name} ${variant}`,
      description: `Freshly prepared ${dishInfo.name} with authentic ${dishInfo.cuisine} flavours.`,
      price: 80 + (dishNumber % 20) * 15,
      category: isVeg ? "Vegetarian" : "Non-Vegetarian",
      is_veg: isVeg,
      cuisine: dishInfo.cuisine,
      is_available: true,
      rating: Number((3.5 + (dishNumber % 15) / 10).toFixed(1)),
      preparation_time: 10 + (dishNumber % 25),
    });
  }
}

if (restaurants.length !== 120 || dishes.length !== 3000) {
  throw new Error("Dataset count validation failed.");
}

fs.writeFileSync(
  path.join(outputDir, "restaurants.json"),
  JSON.stringify(restaurants, null, 2)
);

fs.writeFileSync(
  path.join(outputDir, "dishes.json"),
  JSON.stringify(dishes, null, 2)
);

console.log("Dataset generated successfully!");
console.log(`Restaurants: ${restaurants.length}`);
console.log(`Dishes: ${dishes.length}`);