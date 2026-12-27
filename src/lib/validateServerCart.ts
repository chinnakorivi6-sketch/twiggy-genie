import "server-only";

import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type CartInputItem = {
  dish_id: string;
  quantity: number;
};

type ValidatedItem = {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
};

type ValidationResult =
  | {
      ok: true;
      items: ValidatedItem[];
      totalPaise: number;
      totalAmount: number;
      cartHash: string;
    }
  | {
      ok: false;
      error: string;
    };

export async function validateServerCart(
  input: unknown
): Promise<ValidationResult> {
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) {
    return { ok: false, error: "Invalid cart items" };
  }

  const requested = input as CartInputItem[];

  const validShape = requested.every(
    (item) =>
      item &&
      typeof item.dish_id === "string" &&
      item.dish_id.trim().length > 0 &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      item.quantity <= 99
  );

  if (!validShape) {
    return { ok: false, error: "Invalid dish ID or quantity" };
  }

  const ids = requested.map((item) => item.dish_id.trim());

  if (new Set(ids).size !== ids.length) {
    return { ok: false, error: "Duplicate cart items are not allowed" };
  }

  const { data, error } = await supabaseAdmin
    .from("dishes")
    .select("id,name,price,is_available")
    .in("id", ids)
    .eq("is_available", true);

  if (error) {
    console.error("Server cart price lookup error:", error);
    return { ok: false, error: "Unable to validate menu prices" };
  }

  if (!data || data.length !== ids.length) {
    return {
      ok: false,
      error: "One or more selected dishes are unavailable",
    };
  }

  const dishMap = new Map(data.map((dish) => [String(dish.id), dish]));

  const validatedItems: ValidatedItem[] = [];
  let totalPaise = 0;

  for (const requestedItem of requested) {
    const dish = dishMap.get(requestedItem.dish_id.trim());

    if (!dish || typeof dish.name !== "string") {
      return { ok: false, error: "Selected dish was not found" };
    }

    const price = Number(dish.price);
    const pricePaise = Math.round(price * 100);

    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isSafeInteger(pricePaise) ||
      pricePaise <= 0
    ) {
      return { ok: false, error: "Invalid menu price in database" };
    }

    const lineTotal = pricePaise * requestedItem.quantity;

    if (!Number.isSafeInteger(lineTotal)) {
      return { ok: false, error: "Cart amount is too large" };
    }

    totalPaise += lineTotal;

    if (!Number.isSafeInteger(totalPaise)) {
      return { ok: false, error: "Cart amount is too large" };
    }

    validatedItems.push({
      dish_id: String(dish.id),
      name: dish.name.trim(),
      price,
      quantity: requestedItem.quantity,
    });
  }

  const canonicalCart = [...validatedItems]
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
    .map((item) => ({
      dish_id: item.dish_id,
      quantity: item.quantity,
      price_paise: Math.round(item.price * 100),
    }));

  const cartHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(canonicalCart))
    .digest("hex");

  return {
    ok: true,
    items: validatedItems,
    totalPaise,
    totalAmount: totalPaise / 100,
    cartHash,
  };
}