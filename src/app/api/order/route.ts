
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type OrderItem = {
  name: string;
  price: number;
  quantity: number;
};

// GET: Fetch orders using customer phone number
export async function GET(request: Request) {
  try {
    // SECURITY: Legacy order endpoints are admin-only.
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login as admin." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const phone = (searchParams.get("phone") || "").trim();

    if (!/^[0-9]{10}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          error: "Valid 10-digit phone number is required",
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("phone", phone)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fetch orders error:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to fetch orders",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      orders: data || [],
    });
  } catch (error) {
    console.error("GET orders error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Something went wrong",
      },
      { status: 500 }
    );
  }
}

// POST: Save COD order in Supabase
export async function POST(request: Request) {
  try {
    // SECURITY: Legacy order endpoints are admin-only.
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login as admin." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const {
      order_number,
      customer_name,
      phone,
      address,
      items,
      total_amount,
      payment_method,
    } = body;

    if (
      typeof order_number !== "string" ||
      !order_number.trim() ||
      typeof customer_name !== "string" ||
      !customer_name.trim() ||
      typeof phone !== "string" ||
      !/^[0-9]{10}$/.test(phone.trim()) ||
      typeof address !== "string" ||
      !address.trim() ||
      !Array.isArray(items) ||
      items.length === 0 ||
      !Number.isFinite(Number(total_amount)) ||
      Number(total_amount) <= 0 ||
      !Number.isSafeInteger(
        Math.round(Number(total_amount) * 100)
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order details",
        },
        { status: 400 }
      );
    }

    if (payment_method !== "COD") {
      return NextResponse.json(
        {
          success: false,
          error: "Only COD orders are accepted here",
        },
        { status: 400 }
      );
    }

    const validItems = items.every(
      (item: OrderItem) =>
        item &&
        typeof item.name === "string" &&
        item.name.trim().length > 0 &&
        Number.isFinite(Number(item.price)) &&
        Number(item.price) > 0 &&
        Number.isInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
    );

    if (!validItems) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order items",
        },
        { status: 400 }
      );
    }

    const cleanItems = items.map((item: OrderItem) => ({
      name: item.name.trim(),
      price: Number(item.price),
      quantity: Number(item.quantity),
    }));

    const cleanOrderNumber = order_number.trim();

    const { data: existingOrder, error: lookupError } =
      await supabaseAdmin
        .from("orders")
        .select("*")
        .eq("order_number", cleanOrderNumber)
        .maybeSingle();

    if (lookupError) {
      console.error("Duplicate order lookup error:", lookupError);

      return NextResponse.json(
        {
          success: false,
          error: "Could not check existing order",
        },
        { status: 500 }
      );
    }

    if (existingOrder) {
      return NextResponse.json({
        success: true,
        message: "Order already exists",
        order: existingOrder,
      });
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .insert({
        order_number: cleanOrderNumber,
        customer_name: customer_name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        items: cleanItems,
        total_amount: Number(total_amount),
        payment_method: "COD",
        payment_status: "PENDING",
        order_status: "Placed",
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase COD order insert error:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Failed to save COD order",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "COD order saved successfully",
      order: data,
    });
  } catch (error) {
    console.error("POST orders error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Something went wrong",
      },
      { status: 500 }
    );
  }
}
