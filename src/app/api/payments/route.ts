import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { validateServerCart } from "@/lib/validateServerCart";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid payment details" },
        { status: 400 }
      );
    }

    if (body.currency && body.currency !== "INR") {
      return NextResponse.json(
        { success: false, error: "Only INR payments are supported" },
        { status: 400 }
      );
    }

    const cart = await validateServerCart(body.items);

    if (!cart.ok) {
      return NextResponse.json(
        { success: false, error: cart.error },
        { status: 400 }
      );
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { success: false, error: "Razorpay keys are missing" },
        { status: 500 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const order = await razorpay.orders.create({
      amount: cart.totalPaise,
      currency: "INR",
      receipt: `tg_${Date.now()}`,
      notes: {
        cart_hash: cart.cartHash,
      },
    });

    return NextResponse.json({
      success: true,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      keyId,
    });
  } catch (error) {
    console.error("Payment creation error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to create payment order" },
      { status: 500 }
    );
  }
}