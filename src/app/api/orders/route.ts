import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminAuthenticated } from "@/lib/adminAuth";
import { validateServerCart } from "@/lib/validateServerCart";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const phone = searchParams.get("phone");

    if (!phone) {
      const authenticated = await isAdminAuthenticated();

      if (!authenticated) {
        return NextResponse.json(
          { success: false, error: "Admin authentication required" },
          { status: 401 }
        );
      }

      const { data, error } = await supabaseAdmin
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Admin fetch orders error:", error);
        return NextResponse.json(
          { success: false, error: "Unable to fetch orders" },
          { status: 500 }
        );
      }

      return NextResponse.json({ success: true, orders: data || [] });
    }

    if (!/^[0-9]{10}$/.test(phone.trim())) {
      return NextResponse.json(
        { success: false, error: "Valid 10-digit phone number is required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("phone", phone.trim())
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fetch customer orders error:", error);
      return NextResponse.json(
        { success: false, error: "Unable to fetch orders" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, orders: data || [] });
  } catch (error) {
    console.error("GET orders error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid order details" },
        { status: 400 }
      );
    }

    const {
      order_number,
      customer_name,
      phone,
      address,
      items,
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
      !address.trim()
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid customer or order details" },
        { status: 400 }
      );
    }

    if (payment_method !== "COD") {
      return NextResponse.json(
        { success: false, error: "Only COD orders are accepted here" },
        { status: 400 }
      );
    }

    const cart = await validateServerCart(items);

    if (!cart.ok) {
      return NextResponse.json(
        { success: false, error: cart.error },
        { status: 400 }
      );
    }

    const cleanOrderNumber = order_number.trim();

    const { data: existingOrder, error: lookupError } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("order_number", cleanOrderNumber)
      .maybeSingle();

    if (lookupError) {
      console.error("Duplicate order lookup error:", lookupError);
      return NextResponse.json(
        { success: false, error: "Could not check existing order" },
        { status: 500 }
      );
    }

    if (existingOrder) {
      return NextResponse.json(
        { success: false, error: "This order number is already used" },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .insert({
        order_number: cleanOrderNumber,
        customer_name: customer_name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        items: cart.items.map(({ name, price, quantity }) => ({
          name,
          price,
          quantity,
        })),
        total_amount: cart.totalAmount,
        payment_method: "COD",
        payment_status: "PENDING",
        order_status: "Placed",
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          {
            success: false,
            error: "This order number is already used",
          },
          { status: 409 }
        );
      }

      console.error("Supabase COD order insert error:", error);
      return NextResponse.json(
        { success: false, error: "Failed to save COD order" },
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
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}