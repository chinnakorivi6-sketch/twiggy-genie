
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isAdminAuthenticated } from "@/lib/adminAuth";

const allowedStatuses = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Rejected",
];

const nextStatus: Record<string, string[]> = {
  Placed: ["Accepted", "Rejected"],
  Accepted: ["Preparing"],
  Preparing: ["Out for Delivery"],
  "Out for Delivery": ["Delivered"],
  Delivered: [],
  Rejected: [],
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH: Update order status or COD payment
export async function PATCH(
  request: Request,
  context: RouteContext
) {
  try {
    // ADMIN AUTHENTICATION
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized. Please login as admin.",
        },
        { status: 401 }
      );
    }

    const { id } = await context.params;

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { success: false, error: "Invalid order ID" },
        { status: 400 }
      );
    }

    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid request body" },
        { status: 400 }
      );
    }

    const allowedFields = ["order_status", "payment_status"];

    if (
      Object.keys(body).length === 0 ||
      Object.keys(body).some(
        (key) => !allowedFields.includes(key)
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid update fields" },
        { status: 400 }
      );
    }

    const { data: existingOrder, error: fetchError } =
      await supabaseAdmin
        .from("orders")
        .select("*")
        .eq("id", id)
        .maybeSingle();

    if (fetchError) {
      console.error("Order lookup error:", fetchError);

      return NextResponse.json(
        { success: false, error: "Could not find order" },
        { status: 500 }
      );
    }

    if (!existingOrder) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    const updates: Record<string, string> = {};

    const finalOrderStatus =
      body.order_status !== undefined
        ? body.order_status
        : existingOrder.order_status;

    // ORDER STATUS VALIDATION
    if (body.order_status !== undefined) {
      const newStatus = body.order_status;
      const currentStatus = existingOrder.order_status;

      if (
        typeof newStatus !== "string" ||
        !allowedStatuses.includes(newStatus)
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid order status" },
          { status: 400 }
        );
      }

      if (newStatus !== currentStatus) {
        const permitted = nextStatus[currentStatus] || [];

        if (!permitted.includes(newStatus)) {
          return NextResponse.json(
            {
              success: false,
              error: `Cannot change order from ${currentStatus} to ${newStatus}`,
            },
            { status: 400 }
          );
        }

        updates.order_status = newStatus;
      }
    }

    // COD PAYMENT VALIDATION
    if (body.payment_status !== undefined) {
      if (body.payment_status !== "PAID") {
        return NextResponse.json(
          { success: false, error: "Invalid payment status update" },
          { status: 400 }
        );
      }

      if (existingOrder.payment_method !== "COD") {
        return NextResponse.json(
          {
            success: false,
            error: "Only COD orders can be manually paid",
          },
          { status: 400 }
        );
      }

      if (finalOrderStatus !== "Delivered") {
        return NextResponse.json(
          {
            success: false,
            error: "COD payment can be marked paid only after delivery",
          },
          { status: 400 }
        );
      }

      if (existingOrder.payment_status !== "PAID") {
        updates.payment_status = "PAID";
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({
        success: true,
        message: "No changes required",
        order: existingOrder,
      });
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedOrder, error: updateError } =
      await supabaseAdmin
        .from("orders")
        .update(updates)
        .eq("id", id)
        .eq("order_status", existingOrder.order_status)
        .select()
        .maybeSingle();

    if (updateError) {
      console.error("Order update error:", updateError);

      return NextResponse.json(
        { success: false, error: "Failed to update order" },
        { status: 500 }
      );
    }

    if (!updatedOrder) {
      return NextResponse.json(
        {
          success: false,
          error: "Order was modified. Please refresh and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Order updated successfully",
      order: updatedOrder,
    });

  } catch (error) {
    console.error("PATCH order error:", error);

    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// DELETE: Delete order
export async function DELETE(
  request: Request,
  context: RouteContext
) {
  try {
    // ADMIN AUTHENTICATION
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized. Please login as admin.",
        },
        { status: 401 }
      );
    }

    const { id } = await context.params;

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { success: false, error: "Invalid order ID" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("orders")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Delete order error:", error);

      return NextResponse.json(
        { success: false, error: "Failed to delete order" },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Order deleted successfully",
    });

  } catch (error) {
    console.error("DELETE order error:", error);

    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}
