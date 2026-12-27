import { NextResponse } from "next/server";

type MenuItem = {
  id?: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  category?: string;
  cuisine?: string;
  price: number;
  isVeg?: boolean;
  is_veg?: boolean;
  description?: string;
  ingredients?: string[];
  popularity?: number;
  rating?: string | number;
  is_available?: boolean;
};

type SearchIntent = {
  keywords: string[];
  cuisine: string | null;
  restaurant: string | null;
  restaurantIds: string[];
};

const STOP_WORDS = new Set([
  "i", "want", "would", "like", "please", "give", "show",
  "me", "some", "any", "food", "dish", "dishes", "item",
  "items", "recommend", "recommendation", "recommendations",
  "suggest", "find", "order", "can", "you", "the", "a", "an",
  "is", "are", "for", "with", "and", "or", "of", "to", "in",
  "on", "what", "which", "best", "something", "have", "do",
  "we", "available", "under", "below", "above", "less",
  "than", "more", "budget", "within", "price", "cost",
  "rupees", "rupee", "rs", "inr", "only", "maximum",
  "max", "minimum", "min", "tell", "about", "there",
  "wanting", "looking", "get", "around", "upto", "up",
  "much", "could", "cuisine", "style", "options", "option",
  "restaurant", "restaurants", "from", "at", "near",
  "non", "veg", "vegetarian", "nonvegetarian",
  "meals", "meal", "kindly"
]);

function normalize(value: unknown): string {
  return typeof value === "string"
    ? value.toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}

function findPhrase(
  message: string,
  phrases: string[]
): string | null {
  const padded = ` ${normalize(message)} `;

  return phrases
    .map(normalize)
    .filter(Boolean)
    .filter(phrase => padded.includes(` ${phrase} `))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}

function getBudget(message: string): number | null {
  const value = message
    .replace(/[₹]/g, " ")
    .replace(/â‚¹/g, " ");

  const match = value.match(
    /(?:under|below|within|less\s+than|upto|up\s+to|maximum|max|budget(?:\s+of)?|not\s+more\s+than|at\s+most)\s*(?:\u20B9|rs\.?|inr|rupees?)?\s*(\d+(?:\.\d+)?)/i
  );

  if (!match) return null;

  const amount = Number(match[1]);
  return Number.isFinite(amount) && amount > 0
    ? amount
    : null;
}

function getRequestedCount(message: string): number {
  const value = normalize(message);

  const match = value.match(
    /\b(?:show|suggest|recommend|give|list|find|display)\s+(?:me\s+)?(\d{1,2})\b|\b(\d{1,2})\s+(?:dishes|options|items|recommendations)\b/i
  );

  const requested = Number(match?.[1] ?? match?.[2] ?? 5);

  return Number.isFinite(requested)
    ? Math.max(1, Math.min(requested, 10))
    : 5;
}
function getDiet(message: string): "veg" | "nonveg" | null {
  const value = normalize(message);

  if (
    /\bnon\s*veg\b|\bnon\s*vegetarian\b|\bnonvegetarian\b/.test(value)
  ) {
    return "nonveg";
  }

  if (/\bveg\b|\bvegetarian\b/.test(value)) {
    return "veg";
  }

  return null;
}

function isVegetarian(food: MenuItem): boolean | undefined {
  if (typeof food.isVeg === "boolean") return food.isVeg;
  if (typeof food.is_veg === "boolean") return food.is_veg;
  return undefined;
}

function getRating(food: MenuItem): number {
  const rating = Number(food.rating);
  return Number.isFinite(rating) ? rating : 0;
}

function getSearchIntent(
  message: string,
  menu: MenuItem[]
): SearchIntent {
  const cuisines = [...new Set(
    menu.map(food => normalize(food.cuisine)).filter(Boolean)
  )];

  const restaurantMap = new Map<string, Set<string>>();

  for (const food of menu) {
    const name = normalize(food.restaurantName);
    const id = String(food.restaurantId ?? "").trim();

    if (!name || !id) continue;

    if (!restaurantMap.has(name)) {
      restaurantMap.set(name, new Set());
    }

    restaurantMap.get(name)!.add(id);
  }

  const detectedCuisine = findPhrase(message, cuisines);
  const restaurant = findPhrase(message, [...restaurantMap.keys()]);

  const restaurantIds = restaurant
    ? [...(restaurantMap.get(restaurant) ?? [])]
    : [];

  let remaining = ` ${normalize(message)} `;

  if (restaurant) {
    remaining = remaining.replace(` ${restaurant} `, " ");
  }

  // Remove conversational words such as "show me".
  remaining = remaining
    .replace(
      /\b(?:show|me|please|find|search|looking|look|recommend|suggest|give|list|display|want|need|can|you|i|would|like|some|any|available|options|option|dishes|dish|food|foods|from|menu|the|a|an|of|in|on|at|to|what|are|is|there|do|have|get|tell)\b/g,
      " "
    )
    .replace(/\bnon\s*vegetarian\b|\bnonvegetarian\b|\bnon\s*veg\b/g, " ")
    .replace(/\bvegetarian\b|\bveg\b/g, " ")
    .replace(
      /\b(?:under|below|within|less\s+than|upto|up\s+to|max|maximum|budget|rupees?|rupee|rs|inr|not\s+more\s+than|at\s+most)\b/g,
      " "
    )
    .replace(/[₹]/g, " ")
    .replace(/\d+(?:\.\d+)?/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const rawKeywords = remaining
    .split(/\s+/)
    .filter(word => word.length > 1 && !STOP_WORDS.has(word));

  const cuisineWords = detectedCuisine
    ? detectedCuisine.split(/\s+/)
    : [];

  // If the cuisine name is also an actual dish-name phrase,
  // treat a cuisine-only query as a dish search.
  const cuisineIsAnActualDish =
    cuisineWords.length > 0 &&
    rawKeywords.length === cuisineWords.length &&
    cuisineWords.every(word => rawKeywords.includes(word)) &&
    menu.some(food => {
      const nameWords = new Set(normalize(food.name).split(/\s+/));
      return cuisineWords.every(word => nameWords.has(word));
    });

  let cuisine = detectedCuisine;

  if (cuisine && !cuisineIsAnActualDish) {
    remaining = ` ${remaining} `.replace(` ${cuisine} `, " ").trim();
  } else if (cuisineIsAnActualDish) {
    cuisine = null;
  }

  const keywords = cuisineIsAnActualDish
    ? rawKeywords
    : remaining
        .split(/\s+/)
        .filter(word => word.length > 1 && !STOP_WORDS.has(word));

  return {
    keywords,
    cuisine,
    restaurant,
    restaurantIds
  };
}

function getDishMatchScore(
  food: MenuItem,
  keywords: string[]
): number {
  if (keywords.length === 0) return 0;

  const nameWords = new Set(
    normalize(food.name).split(/\s+/)
  );

  // Match dish names using all meaningful query words.
  // Numbered variants such as "Masala Dosa 2" remain searchable.
  const matchedWords = keywords.filter(keyword =>
    nameWords.has(keyword)
  );

  return matchedWords.length === keywords.length ? 1 : 0;
}
function filterMenu(
  menu: MenuItem[],
  message: string
): MenuItem[] {
  const intent = getSearchIntent(message, menu);
  const budget = getBudget(message);
  const diet = getDiet(message);

  const results = menu.filter(food => {
    if (food.is_available === false) return false;

    if (!food.name?.trim()) return false;
    if (!food.restaurantName?.trim()) return false;
    if (!String(food.restaurantId ?? "").trim()) return false;

    if (!Number.isFinite(food.price) || food.price <= 0) {
      return false;
    }

    if (budget !== null && food.price > budget) {
      return false;
    }

    const veg = isVegetarian(food);

    if (diet === "veg" && veg !== true) return false;
    if (diet === "nonveg" && veg !== false) return false;

    if (
      intent.cuisine &&
      normalize(food.cuisine) !== intent.cuisine
    ) {
      return false;
    }

    if (
      intent.restaurant &&
      !intent.restaurantIds.includes(
        String(food.restaurantId)
      )
    ) {
      return false;
    }

    // Dish identity comes ONLY from the actual dish name.
    // Description and ingredients never create dish matches.
    if (intent.keywords.length > 0) {
      if (getDishMatchScore(food, intent.keywords) === 0) {
        return false;
      }
    }

    return true;
  });

  // Preserve every genuine menu record.
  // Do not remove numbered variants or different restaurant entries.
  return results
    .sort((a, b) =>
      getDishMatchScore(b, intent.keywords) -
        getDishMatchScore(a, intent.keywords) ||
      getRating(b) - getRating(a) ||
      a.price - b.price ||
      (Number(b.popularity) || 0) -
        (Number(a.popularity) || 0)
    )
    .slice(0, 30);
}

function createVerifiedReply(
  candidates: MenuItem[],
  message: string,
  menu: MenuItem[]
): string {
  const budget = getBudget(message);
  const diet = getDiet(message);
  const intent = getSearchIntent(message, menu);

  let heading = "Here are some available dishes from our menu:";

  if (intent.keywords.length > 0) {
    heading = "Here are the matching dishes from our menu:";
  } else if (intent.cuisine) {
    heading = `Here are available ${intent.cuisine} options from our menu:`;
  }

  if (intent.restaurant) {
    heading = `Here are the matching options from ${candidates[0].restaurantName}:`;
  }

  const requestedCount = getRequestedCount(message);

  const lines = candidates.slice(0, requestedCount).map((food, index) => {
    const veg = isVegetarian(food);

    const type = veg === true
      ? "Vegetarian"
      : veg === false
        ? "Non-Vegetarian"
        : "Type not specified";

    // Display the original database name and price without alteration.
    return `${index + 1}. **${food.name}**\n` +
      `   Restaurant: ${food.restaurantName}\n` +
      `   Cuisine: ${food.cuisine || "Not specified"}\n` +
      `   Price: \u20B9${food.price}\n` +
      `   Type: ${type}`;
  });

  let reply = `${heading}\n\n${lines.join("\n\n")}`;

  if (budget !== null) {
    reply += `\n\nAll listed dishes are within your \u20B9${budget} budget.`;
  }

  if (diet === "veg") {
    reply += "\nAll listed dishes satisfy your vegetarian preference.";
  }

  if (diet === "nonveg") {
    reply += "\nAll listed dishes satisfy your non-vegetarian preference.";
  }

  reply += `\n\nShowing ${Math.min(candidates.length, requestedCount)} of ${candidates.length} matching menu options.`;

  return reply;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const message =
      typeof body.message === "string"
        ? body.message.trim()
        : "";

    const menu = body.menu;

    if (!message || message.length > 500) {
      return NextResponse.json(
        {
          error: "Please enter a valid message (maximum 500 characters)."
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(menu) || menu.length === 0) {
      return NextResponse.json(
        {
          error: "Menu data is missing. Please refresh the website."
        },
        { status: 400 }
      );
    }

    const validMenu: MenuItem[] = menu.filter(
      (item: unknown): item is MenuItem => {
        if (!item || typeof item !== "object") return false;

        const food = item as MenuItem;

        return (
          typeof food.id === "string" &&
          food.id.length > 0 &&
          typeof food.restaurantId === "string" &&
          food.restaurantId.length > 0 &&
          typeof food.restaurantName === "string" &&
          food.restaurantName.trim().length > 0 &&
          typeof food.name === "string" &&
          food.name.trim().length > 0 &&
          typeof food.price === "number" &&
          Number.isFinite(food.price) &&
          food.price > 0
        );
      }
    );

    if (validMenu.length === 0) {
      return NextResponse.json({
        reply: "Sorry, no valid dishes are available in our menu.",
        matchedDishes: 0
      });
    }

    const candidates = filterMenu(validMenu, message);

    console.log("[Twiggy AI] Total valid dishes:", validMenu.length);
    console.log("[Twiggy AI] Verified matches:", candidates.length);
    console.log("[Twiggy AI] Query:", message);

    if (candidates.length === 0) {
      return NextResponse.json({
        reply:
          "No matching dishes found in our current menu. Please try another dish, cuisine, restaurant, or budget.",
        matchedDishes: 0
      });
    }

    const reply = createVerifiedReply(
      candidates,
      message,
      validMenu
    );

    return NextResponse.json({
      reply,
      matchedDishes: candidates.length
    });
  } catch (error) {
    console.error("[Twiggy AI] Error:", error);

    return NextResponse.json(
      {
        error: "AI recommendation failed. Please try again."
      },
      { status: 500 }
    );
  }
}
