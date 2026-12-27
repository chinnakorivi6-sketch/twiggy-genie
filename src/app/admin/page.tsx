
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type OrderItem = {
  name: string;
  price: number;
  quantity: number;
};

type DatabaseOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  address: string;
  items: OrderItem[];
  total_amount: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  created_at: string;
};

type Order = {
  id: string;
  orderNumber: string;
  name: string;
  phone: string;
  address: string;
  items: OrderItem[];
  total: number;
  status: string;
  date: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentId: string;
};

const stages = [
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

function formatCurrency(amount: number) {
  return "₹" + Number(amount || 0).toLocaleString("en-IN");
}

function getStatusStyle(status: string) {
  switch (status) {
    case "Accepted":
      return "bg-emerald-100 text-emerald-700";
    case "Preparing":
      return "bg-yellow-100 text-yellow-700";
    case "Out for Delivery":
      return "bg-blue-100 text-blue-700";
    case "Delivered":
      return "bg-green-100 text-green-700";
    case "Rejected":
      return "bg-red-100 text-red-700";
    default:
      return "bg-orange-100 text-orange-700";
  }
}

function mapDatabaseOrder(order: DatabaseOrder): Order {
  return {
    id: order.id,
    orderNumber: order.order_number || order.id,
    name: order.customer_name || "",
    phone: order.phone || "",
    address: order.address || "",
    items: Array.isArray(order.items) ? order.items : [],
    total: Number(order.total_amount || 0),
    status: order.order_status || "Placed",
    date: order.created_at
      ? new Date(order.created_at).toLocaleString("en-IN")
      : "",
    paymentMethod: order.payment_method || "",
    paymentStatus: order.payment_status || "PENDING",
    paymentId: order.razorpay_payment_id || "",
  };
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

export default function AdminDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");

  // Fetch orders from Supabase
  const loadOrders = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);

    try {
      const response = await fetch("/api/orders", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to fetch orders");
      }

      const databaseOrders: DatabaseOrder[] = result.orders || [];

      setOrders(databaseOrders.map(mapDatabaseOrder));
      setError("");
    } catch (err) {
      console.error("Orders loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load orders"
      );
    } finally {
      setLoaded(true);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadOrders();
    }, 0);

    const interval = window.setInterval(() => {
      void loadOrders(false);
    }, 15000);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [loadOrders]);

  // Update order status in Supabase
  async function updateStatus(orderId: string, status: string) {
    const currentOrder = orders.find(
      (order) => order.id === orderId
    );

    if (!currentOrder) {
      alert("Order not found. Please refresh.");
      return;
    }

    const allowedStatuses = nextStatus[currentOrder.status] || [];

    if (!allowedStatuses.includes(status)) {
      alert("This status change is not allowed.");
      return;
    }

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            order_status: status,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Status update failed");
      }

      await loadOrders(false);
      alert("Order status updated successfully!");
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Could not update order status"
      );
    }
  }

  function acceptOrder(orderId: string) {
    if (
      !window.confirm("Are you sure you want to ACCEPT this order?")
    ) {
      return;
    }

    updateStatus(orderId, "Accepted");
  }

  function rejectOrder(orderId: string) {
    if (
      !window.confirm("Are you sure you want to REJECT this order?")
    ) {
      return;
    }

    updateStatus(orderId, "Rejected");
  }

  // Mark COD payment as PAID in Supabase
  async function markAsPaid(order: Order) {
    if (order.paymentMethod !== "COD") {
      alert("Only COD orders can be manually marked as paid.");
      return;
    }

    if (order.status !== "Delivered") {
      alert("Payment can be marked paid only after delivery.");
      return;
    }

    if (order.paymentStatus === "PAID") {
      alert("This order is already paid.");
      return;
    }

    const confirmed = window.confirm(
      `Confirm that ${formatCurrency(order.total)} cash has been collected for order ${order.orderNumber}?`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            payment_status: "PAID",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Payment update failed");
      }

      await loadOrders(false);

      alert("COD payment successfully marked as PAID!");
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Could not update payment"
      );
    }
  }

  // Delete order from Supabase
  async function deleteOrder(order: Order) {
    const confirmed = window.confirm(
      `Are you sure you want to delete order ${order.orderNumber}? This cannot be undone.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Order deletion failed");
      }

      await loadOrders(false);

      alert("Order deleted successfully!");
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Could not delete order"
      );
    }
  }

  // Print invoice
  function printInvoice(order: Order) {
    const invoiceWindow = window.open("", "_blank");

    if (!invoiceWindow) {
      alert("Please allow pop-ups to print the invoice.");
      return;
    }

    const itemsHtml = order.items
      .map(
        (item) => `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${Number(item.quantity || 0)}</td>
            <td>${formatCurrency(item.price)}</td>
            <td>${formatCurrency(
              Number(item.price || 0) *
              Number(item.quantity || 0)
            )}</td>
          </tr>
        `
      )
      .join("");

    const paymentMethod =
      order.paymentMethod === "COD"
        ? "Cash on Delivery"
        : order.paymentMethod === "ONLINE"
        ? "Online Payment"
        : escapeHtml(order.paymentMethod || "Not specified");

    invoiceWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Twiggy Genie Invoice</title>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 35px;
            color: #222;
          }
          .header {
            text-align: center;
            border-bottom: 2px solid #f97316;
            padding-bottom: 20px;
          }
          h1 { color: #f97316; }
          .details {
            margin-top: 25px;
            line-height: 2;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 25px;
          }
          th, td {
            border: 1px solid #ddd;
            padding: 12px;
            text-align: left;
          }
          th { background: #fff0e5; }
          .total {
            text-align: right;
            font-size: 22px;
            font-weight: bold;
            margin-top: 25px;
          }
          .footer {
            text-align: center;
            margin-top: 50px;
            color: #777;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1> Twiggy Genie</h1>
          <h2>Customer Invoice</h2>
          <p>Thank you for ordering with us!</p>
        </div>

        <div class="details">
          <strong>Order Number:</strong> ${escapeHtml(order.orderNumber)}<br>
          <strong>Date:</strong> ${escapeHtml(order.date)}<br>
          <strong>Customer:</strong> ${escapeHtml(order.name)}<br>
          <strong>Mobile:</strong> ${escapeHtml(order.phone)}<br>
          <strong>Address:</strong> ${escapeHtml(order.address)}<br>
          <strong>Order Status:</strong> ${escapeHtml(order.status)}<br>
          <strong>Payment Method:</strong> ${paymentMethod}<br>
          <strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus)}<br>
          <strong>Payment ID:</strong> ${escapeHtml(order.paymentId || "N/A")}
        </div>

        <table>
          <thead>
            <tr>
              <th>Food Item</th>
              <th>Quantity</th>
              <th>Price</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <div class="total">
          Total Amount: ${formatCurrency(order.total)}
        </div>

        <div class="footer">
          <h3>Thank You! Visit Again </h3>
          Twiggy Genie  -  Food Ordering
        </div>

        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `);

    invoiceWindow.document.close();
  }

  // Dashboard calculations
  const paidOrders = orders.filter(
    (order) => order.paymentStatus === "PAID"
  );

  const totalRevenue = paidOrders.reduce(
    (sum, order) => sum + order.total,
    0
  );

  const pendingPayments = orders.filter(
    (order) => order.paymentStatus !== "PAID"
  );

  const pendingPaymentAmount = pendingPayments.reduce(
    (sum, order) => sum + order.total,
    0
  );

  const pendingOrders = orders.filter(
    (order) =>
      order.status !== "Delivered" &&
      order.status !== "Rejected"
  ).length;

  const acceptedOrders = orders.filter(
    (order) => order.status === "Accepted"
  ).length;

  const rejectedOrders = orders.filter(
    (order) => order.status === "Rejected"
  ).length;

  const deliveredOrders = orders.filter(
    (order) => order.status === "Delivered"
  ).length;

  const codOrders = orders.filter(
    (order) => order.paymentMethod === "COD"
  ).length;

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const searchValue = search.toLowerCase();

      const matchesSearch =
        order.orderNumber?.toLowerCase().includes(searchValue) ||
        order.name?.toLowerCase().includes(searchValue) ||
        order.phone?.includes(searchValue);

      const matchesFilter =
        filter === "All" || order.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [orders, search, filter]);

  return (
    <main className="min-h-screen bg-slate-100">

      {/* HEADER */}
      <header className="bg-slate-950 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap justify-between items-center gap-4">

          <div>
            <h1 className="text-3xl font-black">
               Twiggy Genie
            </h1>
            <p className="text-slate-300 mt-1">
              Admin Control Panel
            </p>
          </div>

          <div className="flex gap-3 flex-wrap">
            <button
              onClick={() => loadOrders()}
              disabled={loading}
              className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 px-5 py-3 rounded-xl font-bold"
            >
              {loading ? "Refreshing..." : "↻ Refresh"}
            </button>

            <Link href="/" className="bg-orange-500 hover:bg-orange-600 px-5 py-3 rounded-xl font-bold">
              Customer Website →
            </Link>
          </div>

        </div>
      </header>

      <section className="max-w-7xl mx-auto p-5 md:p-8">

        {/* DASHBOARD */}
        <div className="mb-8">
          <h2 className="text-3xl font-black text-slate-900">
            Dashboard Overview
          </h2>
          <p className="text-slate-500 mt-2">
            Monitor orders, revenue and delivery operations.
          </p>
        </div>

        {error && (
          <div className="bg-red-100 text-red-700 p-4 rounded-xl mb-6">
            <strong>API Error:</strong> {error}
            <button
              onClick={() => loadOrders()}
              className="underline ml-3 font-bold"
            >
              Try Again
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-9">

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-blue-500">
            <p className="text-slate-500">Total Orders</p>
            <h3 className="text-4xl font-black mt-3 text-blue-600">
              {orders.length}
            </h3>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-green-500">
            <p className="text-slate-500">Collected Revenue</p>
            <h3 className="text-4xl font-black mt-3 text-green-600">
              {formatCurrency(totalRevenue)}
            </h3>
            <p className="text-sm text-slate-500 mt-2">
              {paidOrders.length} paid orders
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-orange-500">
            <p className="text-slate-500">Pending Orders</p>
            <h3 className="text-4xl font-black mt-3 text-orange-600">
              {pendingOrders}
            </h3>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-emerald-500">
            <p className="text-slate-500">Accepted Orders</p>
            <h3 className="text-4xl font-black mt-3 text-emerald-600">
              {acceptedOrders}
            </h3>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-red-500">
            <p className="text-slate-500">Rejected Orders</p>
            <h3 className="text-4xl font-black mt-3 text-red-600">
              {rejectedOrders}
            </h3>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-purple-500">
            <p className="text-slate-500">Delivered Orders</p>
            <h3 className="text-4xl font-black mt-3 text-purple-600">
              {deliveredOrders}
            </h3>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-yellow-500">
            <p className="text-slate-500">Pending Payments</p>
            <h3 className="text-4xl font-black mt-3 text-yellow-600">
              {formatCurrency(pendingPaymentAmount)}
            </h3>
            <p className="text-sm text-slate-500 mt-2">
              {pendingPayments.length} unpaid orders
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border-l-4 border-orange-500">
            <p className="text-slate-500">COD Orders</p>
            <h3 className="text-4xl font-black mt-3 text-orange-600">
              {codOrders}
            </h3>
          </div>

        </div>

        {/* CUSTOMER ORDERS */}
        <div className="bg-white rounded-2xl shadow-sm p-5 md:p-7">

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <div>
              <h2 className="text-2xl font-black">
                 Customer Orders
              </h2>
              <p className="text-slate-500 text-sm mt-1">
                Accept, reject and manage customer orders.
              </p>
            </div>

            <span className="bg-orange-100 text-orange-700 px-4 py-2 rounded-full font-bold">
              {filteredOrders.length} Orders
            </span>

          </div>

          {/* SEARCH AND FILTER */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-7">

            <input
              type="text"
              placeholder=" Search orders..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border rounded-xl p-3 outline-none focus:ring-2 focus:ring-orange-400"
            />

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full border rounded-xl p-3 bg-white"
            >
              <option value="All">All Orders</option>

              {stages.map((stage) => (
                <option key={stage} value={stage}>
                  {stage} Orders
                </option>
              ))}
            </select>

          </div>

          {!loaded ? (
            <div className="text-center p-10">
              Loading orders from Supabase...
            </div>
          ) : filteredOrders.length === 0 ? (

            <div className="text-center py-14 bg-slate-50 rounded-2xl">
              <p className="text-5xl mb-4"></p>
              <h3 className="text-xl font-bold">
                No Orders Found
              </h3>
            </div>

          ) : (

            <div className="space-y-6">

              {filteredOrders.map((order) => (

                <div
                  key={order.id}
                  className="border border-slate-200 rounded-2xl p-5 md:p-6 hover:shadow-md transition"
                >

                  {/* ORDER HEADER */}
                  <div className="flex flex-wrap justify-between items-center gap-4 border-b pb-4">

                    <div>
                      <p className="text-xs text-slate-500 font-bold uppercase">
                        Order Number
                      </p>

                      <h3 className="text-xl font-black text-orange-600 mt-1 break-all">
                        {order.orderNumber}
                      </h3>

                      <p className="text-xs text-slate-400 mt-1 break-all">
                        Database ID: {order.id}
                      </p>

                      <p className="text-sm text-slate-500 mt-1">
                        {order.date}
                      </p>
                    </div>

                    <span className={`px-4 py-2 rounded-full font-bold text-sm ${getStatusStyle(order.status)}`}>
                      {order.status}
                    </span>

                  </div>

                  {/* CUSTOMER AND ITEMS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-7 mt-6">

                    <div>
                      <h4 className="font-black text-lg mb-4">
                         Customer Details
                      </h4>

                      <p className="mb-3">
                        <strong>Name:</strong> {order.name}
                      </p>

                      <p className="mb-3">
                        <strong>Mobile:</strong> {order.phone}
                      </p>

                      <p className="leading-relaxed break-words">
                        <strong>Address:</strong> {order.address}
                      </p>
                    </div>

                    <div>
                      <h4 className="font-black text-lg mb-4">
                         Ordered Items
                      </h4>

                      {order.items.map((item, index) => (

                        <div
                          key={index}
                          className="flex justify-between gap-3 py-2 border-b border-dashed"
                        >
                          <span>
                            {item.name} × {item.quantity}
                          </span>

                          <span className="font-bold">
                            {formatCurrency(
                              item.price * item.quantity
                            )}
                          </span>
                        </div>

                      ))}

                      <div className="flex justify-between items-center mt-4 pt-3">

                        <span className="font-black text-lg">
                          Order Total
                        </span>

                        <span className="text-green-600 text-2xl font-black">
                          {formatCurrency(order.total)}
                        </span>

                      </div>
                    </div>

                  </div>

                  {/* PAYMENT MANAGEMENT */}
                  <div className="border-t mt-6 pt-5">

                    <h4 className="font-black text-lg mb-4">
                       Payment Management
                    </h4>

                    <div className="flex flex-wrap gap-3 mb-3">

                      <span className="bg-slate-100 text-slate-700 px-4 py-2 rounded-xl font-bold">
                        Method: {
                          order.paymentMethod === "COD"
                            ? "Cash on Delivery"
                            : order.paymentMethod === "ONLINE"
                            ? "Online Payment"
                            : order.paymentMethod
                        }
                      </span>

                      <span className={`px-4 py-2 rounded-xl font-bold ${
                        order.paymentStatus === "PAID"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}>
                        Payment: {order.paymentStatus}
                      </span>

                    </div>

                    {order.paymentId && (
                      <p className="text-sm text-slate-500 mb-3 break-all">
                        Payment ID: {order.paymentId}
                      </p>
                    )}

                    {order.paymentMethod === "COD" &&
                      order.paymentStatus !== "PAID" && (

                      <div className="mt-4">

                        {order.status === "Delivered" ? (
                          <button
                            onClick={() => markAsPaid(order)}
                            className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-bold transition"
                          >
                            ✓ Mark COD as Paid
                          </button>
                        ) : (
                          <p className="text-sm text-yellow-700 bg-yellow-50 p-3 rounded-xl">
                            Cash collection can be confirmed after successful delivery.
                          </p>
                        )}

                      </div>
                    )}

                    {order.paymentStatus === "PAID" && (
                      <p className="text-green-700 font-bold mt-3">
                        ✓ Payment successfully completed.
                      </p>
                    )}

                  </div>

                  {/* ACCEPT / REJECT */}
                  {order.status === "Placed" && (

                    <div className="border-t mt-6 pt-5">

                      <h4 className="font-black text-lg mb-4">
                         Order Decision
                      </h4>

                      <div className="flex flex-wrap gap-3">

                        <button
                          onClick={() => acceptOrder(order.id)}
                          className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-bold transition"
                        >
                          ✓ Accept Order
                        </button>

                        <button
                          onClick={() => rejectOrder(order.id)}
                          className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-xl font-bold transition"
                        >
                          ✕ Reject Order
                        </button>

                      </div>

                    </div>

                  )}

                  {/* DELIVERY STATUS */}
                  {order.status !== "Placed" &&
                    (nextStatus[order.status] || []).filter(
                      (stage) => stage !== "Rejected"
                    ).length > 0 && (

                    <div className="border-t mt-6 pt-5">

                      <label className="block font-bold mb-3">
                         Update Delivery Status
                      </label>

                      <select
                        value={order.status}
                        onChange={(e) =>
                          updateStatus(order.id, e.target.value)
                        }
                        className="w-full md:w-96 border rounded-xl p-3 bg-white"
                      >
                        <option value={order.status} disabled>
                          {order.status}
                        </option>

                        {(nextStatus[order.status] || [])
                          .filter((stage) => stage !== "Rejected")
                          .map((stage) => (
                            <option key={stage} value={stage}>
                              {stage}
                            </option>
                          ))}
                      </select>

                    </div>

                  )}

                  {order.status === "Rejected" && (
                    <div className="mt-5 p-4 bg-red-50 text-red-700 rounded-xl font-bold">
                      ✕ This order has been rejected.
                    </div>
                  )}

                  {order.status === "Delivered" && (
                    <div className="mt-5 p-4 bg-green-50 text-green-700 rounded-xl font-bold">
                      ✓ This order has been successfully delivered.
                    </div>
                  )}

                  {/* ACTION BUTTONS */}
                  <div className="flex flex-wrap gap-3 mt-5 border-t pt-5">

                    <button
                      onClick={() => printInvoice(order)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold"
                    >
                       Print Invoice
                    </button>

                    <button
                      onClick={() => deleteOrder(order)}
                      className="bg-red-600 hover:bg-red-700 text-white px-5 py-3 rounded-xl font-bold"
                    >
                       Delete Order
                    </button>

                  </div>

                </div>

              ))}

            </div>

          )}

        </div>

        <footer className="text-center text-slate-500 text-sm mt-10 pb-5">
           Twiggy Genie Admin Dashboard  -  2026
        </footer>

      </section>
    </main>
  );
}
