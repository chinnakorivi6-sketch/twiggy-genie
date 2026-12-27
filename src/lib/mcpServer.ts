import "server-only";

import crypto from "node:crypto";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { validateServerCart } from "@/lib/validateServerCart";

type CartItem = {
  dish_id: string;
  quantity: number;
};

type CartPayload = {
  type: "cart";
  items: CartItem[];
  exp: number;
};

type PreviewPayload = {
  type: "preview";
  items: CartItem[];
  cartHash: string;
  customer_name: string;
  phone: string;
  address: string;
  payment_method: "COD";
  exp: number;
};

function secret(): string {
  const value = process.env.MCP_SIGNING_SECRET;
  if (!value || value.length < 32) {
    throw new Error("MCP_SIGNING_SECRET is missing or too short");
  }
  return value;
}

function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret())
    .update(body)
    .digest("base64url");

  return `${body}.${signature}`;
}

function verify<T>(token: string, type: string): T | null {
  try {
    if (typeof token !== "string" || token.length > 12000) return null;

    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const expected = crypto
      .createHmac("sha256", secret())
      .update(parts[0])
      .digest();

    const actual = Buffer.from(parts[1], "base64url");

    if (
      actual.length !== expected.length ||
      !crypto.timingSafeEqual(actual, expected)
    ) return null;

    const payload = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8")
    );

    if (
      payload.type !== type ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) return null;

    return payload as T;
  } catch {
    return null;
  }
}

function output(data: unknown) {
  return {
    content: [
      { type: "text" as const, text: JSON.stringify(data) }
    ]
  };
}

function failure(message: string) {
  return output({ success: false, error: message });
}

async function validatedCart(items: CartItem[]) {
  return validateServerCart(items);
}

function createServer() {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0"
  });

  // TOOL 1: Search restaurants
  server.registerTool(
    "search_restaurants",
    {
      description: "Search active Twiggy Genie restaurants by name and city.",
      inputSchema: z.object({
        query: z.string().trim().max(100).optional(),
        city: z.string().trim().max(80).optional(),
        limit: z.number().int().min(1).max(50).default(10)
      })
    },
    async ({ query, city, limit }) => {
      try {
        let request = supabaseAdmin
          .from("restaurants")
          .select("id,name,slug,description,cuisine,address,city,state,rating")
          .eq("is_active", true)
          .limit(limit);

        if (query) request = request.ilike("name", `%${query}%`);
        if (city) request = request.ilike("city", `%${city}%`);

        const { data, error } = await request;

        if (error) throw error;

        return output({
          success: true,
          count: data?.length || 0,
          restaurants: data || []
        });
      } catch {
        return failure("Restaurant search failed");
      }
    }
  );

  // TOOL 2: Get menu
  server.registerTool(
    "get_menu",
    {
      description: "Get available dishes and current prices.",
      inputSchema: z.object({
        restaurant_id: z.string().trim().optional(),
        cuisine: z.string().trim().max(80).optional(),
        limit: z.number().int().min(1).max(100).default(30)
      })
    },
    async ({ restaurant_id, cuisine, limit }) => {
      try {
        let request = supabaseAdmin
          .from("dishes")
          .select("id,restaurant_id,name,description,category,cuisine,price,is_veg,preparation_time_minutes,image_url")
          .eq("is_available", true)
          .limit(limit);

        if (restaurant_id) {
          request = request.eq("restaurant_id", restaurant_id);
        }

        if (cuisine) {
          request = request.ilike("cuisine", `%${cuisine}%`);
        }

        const { data, error } = await request;

        if (error) throw error;

        return output({
          success: true,
          count: data?.length || 0,
          dishes: data || []
        });
      } catch {
        return failure("Menu retrieval failed");
      }
    }
  );

  // TOOL 3: Add to isolated MCP cart
  server.registerTool(
    "add_to_cart",
    {
      description: "Create an isolated signed MCP cart using database dish IDs.",
      inputSchema: z.object({
        items: z.array(z.object({
          dish_id: z.string().trim().min(1).max(100),
          quantity: z.number().int().min(1).max(99)
        })).min(1).max(50)
      })
    },
    async ({ items }) => {
      try {
        const cart = await validatedCart(items);

        if (!cart.ok) return failure(cart.error);

        const token = sign({
          type: "cart",
          items,
          exp: Math.floor(Date.now() / 1000) + 7200
        } satisfies CartPayload);

        return output({
          success: true,
          cart_token: token,
          items: cart.items,
          total: cart.totalAmount,
          currency: "INR",
          expires_in_seconds: 7200
        });
      } catch {
        return failure("Unable to create cart");
      }
    }
  );

  // TOOL 4: View cart
  server.registerTool(
    "view_cart",
    {
      description: "View and revalidate an isolated MCP cart.",
      inputSchema: z.object({
        cart_token: z.string().min(1).max(12000)
      })
    },
    async ({ cart_token }) => {
      try {
        const payload = verify<CartPayload>(cart_token, "cart");

        if (!payload) return failure("Invalid or expired cart");

        const cart = await validatedCart(payload.items);

        if (!cart.ok) return failure(cart.error);

        return output({
          success: true,
          items: cart.items,
          total: cart.totalAmount,
          currency: "INR",
          cart_hash: cart.cartHash
        });
      } catch {
        return failure("Unable to view cart");
      }
    }
  );

  // TOOL 5: Preview order
  server.registerTool(
    "preview_order",
    {
      description: "Validate customer details and server-side prices before COD order placement.",
      inputSchema: z.object({
        cart_token: z.string().min(1).max(12000),
        customer_name: z.string().trim().min(2).max(100),
        phone: z.string().regex(/^[0-9]{10}$/),
        address: z.string().trim().min(5).max(500),
        payment_method: z.literal("COD")
      })
    },
    async (args) => {
      try {
        const cartPayload = verify<CartPayload>(
          args.cart_token,
          "cart"
        );

        if (!cartPayload) return failure("Invalid or expired cart");

        const cart = await validatedCart(cartPayload.items);

        if (!cart.ok) return failure(cart.error);

        const previewToken = sign({
          type: "preview",
          items: cartPayload.items,
          cartHash: cart.cartHash,
          customer_name: args.customer_name,
          phone: args.phone,
          address: args.address,
          payment_method: "COD",
          exp: Math.floor(Date.now() / 1000) + 600
        } satisfies PreviewPayload);

        return output({
          success: true,
          preview_token: previewToken,
          customer_name: args.customer_name,
          total: cart.totalAmount,
          currency: "INR",
          payment_method: "COD",
          expires_in_seconds: 600,
          message: "Review the order before confirming placement."
        });
      } catch {
        return failure("Unable to preview order");
      }
    }
  );

  // TOOL 6: Place order
  server.registerTool(
    "place_order",
    {
      description: "Place a validated COD order after preview confirmation.",
      inputSchema: z.object({
        preview_token: z.string().min(1).max(12000)
      })
    },
    async ({ preview_token }) => {
      try {
        const preview = verify<PreviewPayload>(
          preview_token,
          "preview"
        );

        if (!preview) return failure("Invalid or expired order preview");

        const cart = await validatedCart(preview.items);

        if (!cart.ok) return failure(cart.error);

        if (cart.cartHash !== preview.cartHash) {
          return failure("Menu prices or cart contents changed. Preview again.");
        }

        // Deterministic order number helps prevent preview-token replay.
        const orderNumber = "TG-MCP-" + crypto
          .createHash("sha256")
          .update(preview_token)
          .digest("hex")
          .slice(0, 16)
          .toUpperCase();

        const { data: existing, error: lookupError } = await supabaseAdmin
          .from("orders")
          .select("id,order_number,phone,total_amount,payment_method,order_status")
          .eq("order_number", orderNumber)
          .maybeSingle();

        if (lookupError) throw lookupError;

        if (existing) {
          if (existing.phone !== preview.phone) {
            return failure("Order ownership verification failed");
          }

          return output({
            success: true,
            duplicate_prevented: true,
            order: existing
          });
        }

        const { data, error } = await supabaseAdmin
          .from("orders")
          .insert({
            order_number: orderNumber,
            customer_name: preview.customer_name,
            phone: preview.phone,
            address: preview.address,
            items: cart.items.map(item => ({
              name: item.name,
              price: item.price,
              quantity: item.quantity
            })),
            total_amount: cart.totalAmount,
            payment_method: "COD",
            payment_status: "PENDING",
            order_status: "Placed"
          })
          .select("id,order_number,customer_name,phone,total_amount,payment_method,payment_status,order_status,created_at")
          .single();

        if (error) {
          if (error.code === "23505") {
            return failure("Order already submitted. Check order tracking.");
          }
          console.error("MCP order insert error:", error);
          return failure("Order could not be saved");
        }

        return output({
          success: true,
          message: "COD order placed successfully",
          order: data
        });
      } catch {
        return failure("Unable to place order");
      }
    }
  );

  // TOOL 7: Track order
  server.registerTool(
    "track_order",
    {
      description: "Track an order using its order number and customer phone.",
      inputSchema: z.object({
        order_number: z.string().trim().min(1).max(80),
        phone: z.string().regex(/^[0-9]{10}$/)
      })
    },
    async ({ order_number, phone }) => {
      try {
        const { data, error } = await supabaseAdmin
          .from("orders")
          .select("order_number,items,total_amount,payment_method,payment_status,order_status,created_at,updated_at")
          .eq("order_number", order_number)
          .eq("phone", phone)
          .maybeSingle();

        if (error) throw error;
        if (!data) return failure("Order not found or ownership not verified");

        return output({
          success: true,
          order: data
        });
      } catch {
        return failure("Unable to track order");
      }
    }
  );

  // TOOL 8: Cancel order
  server.registerTool(
    "cancel_order",
    {
      description: "Cancel an eligible unpaid COD order before acceptance.",
      inputSchema: z.object({
        order_number: z.string().trim().min(1).max(80),
        phone: z.string().regex(/^[0-9]{10}$/)
      })
    },
    async ({ order_number, phone }) => {
      try {
        const { data, error } = await supabaseAdmin
          .from("orders")
          .update({
            order_status: "Rejected",
            updated_at: new Date().toISOString()
          })
          .eq("order_number", order_number)
          .eq("phone", phone)
          .eq("payment_method", "COD")
          .eq("payment_status", "PENDING")
          .eq("order_status", "Placed")
          .select("order_number,order_status")
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          return failure(
            "Order cannot be cancelled. It may be paid, accepted, or not owned by this customer."
          );
        }

        return output({
          success: true,
          message: "Cancellation recorded",
          order: data,
          status_note: "Existing database lifecycle uses Rejected for cancelled orders."
        });
      } catch {
        return failure("Unable to cancel order");
      }
    }
  );

  return server;
}

export const mcpHandler = createMcpHandler(createServer, {
  responseMode: "json"
});