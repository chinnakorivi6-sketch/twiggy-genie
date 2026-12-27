
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const allowedStatuses = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Rejected",
];

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH: Update order status or COD payment status
export async function PATCH(
  request: Request,
  context: RouteContext
) {
  try {
    // SECURITY: Legacy order endpoints are admin-only.
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login as admin." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { success: false, error: "Invalid order ID" },
        { status: 400 }
      );
    }

    // Get existing order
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

    // Update delivery status
    if (body.order_status !== undefined) {
      if (!allowedStatuses.includes(body.order_status)) {
        return NextResponse.json(
          { success: false, error: "Invalid order status" },
          { status: 400 }
        );
      }

      if (existingOrder.order_status === "Rejected") {
        return NextResponse.json(
          { success: false, error: "Rejected orders cannot be changed" },
          { status: 400 }
        );
      }

      if (existingOrder.order_status === "Delivered") {
        return NextResponse.json(
          { success: false, error: "Delivered orders cannot be changed" },
          { status: 400 }
        );
      }

      updates.order_status = body.order_status;
    }

    // Mark COD payment as paid
    if (body.payment_status !== undefined) {
      if (body.payment_status !== "PAID") {
        return NextResponse.json(
          { success: false, error: "Invalid payment status update" },
          { status: 400 }
        );
      }

      if (existingOrder.payment_method !== "COD") {
        return NextResponse.json(
          { success: false, error: "Only COD orders can be manually paid" },
          { status: 400 }
        );
      }

      if (existingOrder.order_status !== "Delivered") {
        return NextResponse.json(
          {
            success: false,
            error: "COD payment can be marked paid only after delivery",
          },
          { status: 400 }
        );
      }

      if (existingOrder.payment_status === "PAID") {
        return NextResponse.json({
          success: true,
          message: "Payment is already marked as paid",
          order: existingOrder,
        });
      }

      updates.payment_status = "PAID";
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid changes provided" },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedOrder, error: updateError } =
      await supabaseAdmin
        .from("orders")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

    if (updateError) {
      console.error("Order update error:", updateError);

      return NextResponse.json(
        { success: false, error: "Failed to update order" },
        { status: 500 }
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

// DELETE: Delete an order
export async function DELETE(
  request: Request,
  context: RouteContext
) {
  try {
    // SECURITY: Legacy order endpoints are admin-only.
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please login as admin." },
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
