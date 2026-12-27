import { NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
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

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      order_number,
      customer_name,
      phone,
      address,
      items,
    } = body;

    const keyId = process.env.RAZORPAY_KEY_ID;
    const secret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !secret) {
      return NextResponse.json(
        { success: false, error: "Razorpay credentials missing" },
        { status: 500 }
      );
    }

    if (
      typeof razorpay_order_id !== "string" ||
      !razorpay_order_id.trim() ||
      typeof razorpay_payment_id !== "string" ||
      !razorpay_payment_id.trim() ||
      typeof razorpay_signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(razorpay_signature)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid payment details" },
        { status: 400 }
      );
    }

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

    // Recalculate prices from Supabase; never trust browser prices.
    const cart = await validateServerCart(items);

    if (!cart.ok) {
      return NextResponse.json(
        { success: false, error: cart.error },
        { status: 400 }
      );
    }

    // Verify Razorpay signature.
    const generatedSignature = crypto
      .createHmac("sha256", secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const received = Buffer.from(razorpay_signature, "hex");
    const generated = Buffer.from(generatedSignature, "hex");

    if (
      received.length !== generated.length ||
      !crypto.timingSafeEqual(generated, received)
    ) {
      return NextResponse.json(
        { success: false, error: "Payment signature verification failed" },
        { status: 400 }
      );
    }

    const credentials = Buffer.from(`${keyId}:${secret}`).toString("base64");
    const headers = { Authorization: `Basic ${credentials}` };

    const [orderResponse, paymentResponse] = await Promise.all([
      fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
        { headers, cache: "no-store" }
      ),
      fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
        { headers, cache: "no-store" }
      ),
    ]);

    if (!orderResponse.ok || !paymentResponse.ok) {
      return NextResponse.json(
        { success: false, error: "Could not verify payment with Razorpay" },
        { status: 502 }
      );
    }

    const [order, payment] = await Promise.all([
      orderResponse.json(),
      paymentResponse.json(),
    ]);

    if (
      payment.order_id !== razorpay_order_id ||
      order.id !== razorpay_order_id
    ) {
      return NextResponse.json(
        { success: false, error: "Payment order ID mismatch" },
        { status: 400 }
      );
    }

    if (payment.status !== "captured") {
      return NextResponse.json(
        { success: false, error: "Payment has not been captured" },
        { status: 400 }
      );
    }

    if (
      order.currency !== "INR" ||
      payment.currency !== "INR" ||
      !Number.isSafeInteger(order.amount) ||
      order.amount !== cart.totalPaise ||
      payment.amount !== cart.totalPaise
    ) {
      return NextResponse.json(
        { success: false, error: "Payment amount or currency mismatch" },
        { status: 400 }
      );
    }

    // Ensure the paid Razorpay order belongs to this exact validated cart.
    if (
      !order.notes ||
      typeof order.notes.cart_hash !== "string" ||
      order.notes.cart_hash !== cart.cartHash
    ) {
      return NextResponse.json(
        { success: false, error: "Paid cart does not match verified cart" },
        { status: 400 }
      );
    }

    const { data: existingPayment, error: paymentLookupError } =
      await supabaseAdmin
        .from("orders")
        .select("*")
        .eq("razorpay_payment_id", razorpay_payment_id)
        .maybeSingle();

    if (paymentLookupError) {
      console.error("Existing payment lookup error:", paymentLookupError);
      return NextResponse.json(
        { success: false, error: "Could not check existing payment" },
        { status: 500 }
      );
    }

    if (existingPayment) {
      if (existingPayment.razorpay_order_id !== razorpay_order_id) {
        return NextResponse.json(
          { success: false, error: "Payment ID is already linked to another order" },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Order already saved",
        order: existingPayment,
      });
    }

    const cleanOrderNumber = order_number.trim();

    const { data: existingOrder, error: orderLookupError } =
      await supabaseAdmin
        .from("orders")
        .select("id")
        .eq("order_number", cleanOrderNumber)
        .maybeSingle();

    if (orderLookupError) {
      console.error("Existing order lookup error:", orderLookupError);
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

    const { data: savedOrder, error: insertError } = await supabaseAdmin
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
        payment_method: "ONLINE",
        payment_status: "PAID",
        order_status: "Placed",
        razorpay_order_id,
        razorpay_payment_id,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Supabase online order insert error:", insertError);

      if (insertError.code === "23505") {
        const { data: duplicatePayment, error: duplicateLookupError } =
          await supabaseAdmin
            .from("orders")
            .select("*")
            .eq("razorpay_payment_id", razorpay_payment_id)
            .maybeSingle();

        if (duplicateLookupError) {
          console.error("Duplicate payment lookup error:", duplicateLookupError);
          return NextResponse.json(
            { success: false, error: "Payment was verified, but order status could not be confirmed. Contact support with your Payment ID." },
            { status: 500 }
          );
        }

        if (
          duplicatePayment &&
          duplicatePayment.razorpay_order_id === razorpay_order_id
        ) {
          return NextResponse.json({
            success: true,
            message: "Order already saved",
            order: duplicatePayment,
          });
        }

        return NextResponse.json(
          {
            success: false,
            error: "This payment or order number has already been processed. Contact support with your Payment ID if your order is not visible.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: "Payment verified but order could not be saved. Contact support with your Payment ID.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Payment verified and order saved successfully",
      payment: {
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
      },
      order: savedOrder,
    });
  } catch (error) {
    console.error("Payment verification error:", error);
    return NextResponse.json(
      { success: false, error: "Payment verification failed" },
      { status: 500 }
    );
  }
}