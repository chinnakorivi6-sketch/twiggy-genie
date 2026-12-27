"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Food = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  category: string;
  cuisine: string;
  price: number;
  emoji: string;
  rating: string;
  time: string;
  description: string;
  image_url: string | null;
  isVeg: boolean;
  popularity: number;
};

type CartItem = {
  id: string;
  quantity: number;
};

type DatabaseDish = {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  category: string | null;
  cuisine: string | null;
  price: number | string;
  is_veg: boolean;
  preparation_time_minutes: number | null;
  popularity: number | null;
  is_available: boolean;
  image_url: string | null;
  ingredients: string[] | null;
};

type DatabaseRestaurant = {
  id: string;
  name: string;
  rating: number | string | null;
  is_active: boolean;
};

type MenuResponse = {
  success: boolean;
  restaurants: DatabaseRestaurant[];
  dishes: DatabaseDish[];
  counts: {
    restaurants: number;
    dishes: number;
  };
  error?: string;
};

type OrderItem = {
  name: string;
  price: number;
  quantity: number;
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
  paymentMethod?: "COD" | "ONLINE";
  paymentStatus?: string;
  paymentId?: string;
};

type DatabaseOrder = {
  id: string;
  order_number?: string | null;
  customer_name?: string | null;
  phone?: string | null;
  address?: string | null;
  items?: OrderItem[] | null;
  total_amount?: number | string | null;
  order_status?: string | null;
  created_at?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  razorpay_payment_id?: string | null;
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

type RazorpayPaymentSuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayPaymentFailure = {
  error: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
};

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: {
    name: string;
    contact: string;
  };
  theme: {
    color: string;
  };
  handler: (paymentResponse: RazorpayPaymentSuccess) => void | Promise<void>;
  modal: {
    ondismiss: () => void;
  };
};

type RazorpayInstance = {
  on: (
    event: "payment.failed",
    handler: (response: RazorpayPaymentFailure) => void
  ) => void;
  open: () => void;
};

declare global {
  interface Window {
    Razorpay: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

const UPDATE_EVENT = "twiggy-orders-updated";



const orderStatuses = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for Delivery",
  "Delivered",
];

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
  const paymentMethod =
    String(order.payment_method || "").toUpperCase() === "COD"
      ? "COD"
      : String(order.payment_method || "").toUpperCase() === "ONLINE"
      ? "ONLINE"
      : undefined;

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
    paymentMethod,
    paymentStatus: order.payment_status || "PENDING",
    paymentId: order.razorpay_payment_id || undefined,
  };
}

export default function Home() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedRestaurant, setSelectedRestaurant] = useState("All");
  const [search, setSearch] = useState("");

  // VEG / NON-VEG FILTER
  const [selectedFoodType, setSelectedFoodType] = useState("All");

  // CUISINE FILTER
  const [selectedCuisine, setSelectedCuisine] = useState("All");

  const [foods, setFoods] = useState<Food[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [menuCounts, setMenuCounts] = useState({
    restaurants: 0,
    dishes: 0,
  });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerPhoneLoaded, setCustomerPhoneLoaded] = useState(false);

  // RESTORE CUSTOMER PHONE FROM BROWSER
  useEffect(() => {
    const savedPhone = localStorage.getItem("twiggy-customer-phone");

    if (savedPhone && /^[0-9]{10}$/.test(savedPhone)) {
      setCustomerPhone(savedPhone);
    }

    setCustomerPhoneLoaded(true);
  }, []);

  // SAVE CUSTOMER PHONE IN BROWSER
  useEffect(() => {
    if (!customerPhoneLoaded) return;

    if (/^[0-9]{10}$/.test(customerPhone)) {
      localStorage.setItem("twiggy-customer-phone", customerPhone);
    }
  }, [customerPhone, customerPhoneLoaded]);
  const [customerAddress, setCustomerAddress] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "COD">("ONLINE");
  const [isPaying, setIsPaying] = useState(false);

  const [showCheckout, setShowCheckout] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [activeSection, setActiveSection] = useState("menu");

  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! Welcome to Twiggy Genie 🍽️ Tell me what you would like to eat. I can help you find delicious food!",
    },
  ]);

  const [chatLoading, setChatLoading] = useState(false);
  const [notice, setNotice] = useState("");

  const categories = useMemo(() => {
    const values = Array.from(
      new Set(foods.map((food) => food.category).filter(Boolean))
    );

    return ["All", ...values.sort((a, b) => a.localeCompare(b))];
  }, [foods]);

  // LOAD LIVE MENU FROM SUPABASE
  useEffect(() => {
    let cancelled = false;

    async function loadLiveMenu() {
      setMenuLoading(true);
      setMenuError("");

      try {
        const response = await fetch("/api/menu", {
          method: "GET",
          cache: "no-store",
        });

        const data: MenuResponse = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || "Unable to load menu.");
        }

        const restaurantMap = new Map(
          data.restaurants.map((restaurant) => [
            restaurant.id,
            restaurant,
          ])
        );

        const liveFoods: Food[] = data.dishes
          .filter((dish) => dish.is_available)
          .filter((dish) => restaurantMap.has(dish.restaurant_id))
          .map((dish) => {
            const restaurant = restaurantMap.get(dish.restaurant_id)!;

            return {
              id: dish.id,
              restaurantId: dish.restaurant_id,
              restaurantName: restaurant.name,
              name: dish.name,
              category: dish.category || "Other",
              cuisine: dish.cuisine || "",
              price: Number(dish.price),
              emoji: dish.is_veg ? "🥗" : "🍗",
              rating: restaurant.rating
                ? String(restaurant.rating)
                : "New",
              time: `${dish.preparation_time_minutes ?? 25} min`,
              description: dish.description || "Delicious food from " + restaurant.name,
              image_url: dish.image_url,
              isVeg: dish.is_veg,
              popularity: dish.popularity ?? 0,
            };
          })
          .filter((food) => Number.isFinite(food.price) && food.price > 0);

        if (!cancelled) {
          setFoods(liveFoods);
          setMenuCounts(data.counts);
        }
      } catch (error) {
        console.error("Live menu loading error:", error);

        if (!cancelled) {
          setMenuError(
            error instanceof Error
              ? error.message
              : "Unable to load menu."
          );
        }
      } finally {
        if (!cancelled) {
          setMenuLoading(false);
        }
      }
    }

    loadLiveMenu();

    return () => {
      cancelled = true;
    };
  }, []);

  // LOAD ORDERS FROM SUPABASE
  const loadOrdersFromSupabase = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setOrdersLoaded(false);
    }

    try {
      if (!customerPhoneLoaded || !/^[0-9]{10}$/.test(customerPhone)) {
        setOrders([]);
        setOrdersLoaded(true);
        return;
      }

      const response = await fetch(
        `/api/orders?phone=${encodeURIComponent(customerPhone)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !Array.isArray(data.orders)) {
        throw new Error(data.error || "Unable to load orders from server.");
      }

      const databaseOrders: Order[] = data.orders.map(
        (order: DatabaseOrder) => mapDatabaseOrder(order)
      );

      setOrders(databaseOrders);

      setSelectedOrderId((currentId) => {
        if (!currentId) return currentId;

        const stillExists = databaseOrders.some(
          (order) => order.id === currentId
        );

        return stillExists ? currentId : "";
      });
    } catch (error) {
      console.error("Supabase orders loading error:", error);

      if (showLoading) {
        setNotice(
          error instanceof Error
            ? error.message
            : "Unable to load orders. Please refresh."
        );
      }
    } finally {
      setOrdersLoaded(true);
    }
  }, [customerPhone, customerPhoneLoaded]);

  // INITIAL LOAD AND AUTOMATIC ORDER STATUS SYNC
  useEffect(() => {
    const initialLoadTimeout = window.setTimeout(() => {
      void loadOrdersFromSupabase(true);
    }, 0);

    const interval = window.setInterval(() => {
      void loadOrdersFromSupabase(false);
    }, 5000);

    const handleStorageUpdate = () => {
      loadOrdersFromSupabase(false);
    };

    const handleCustomOrderUpdate = () => {
      loadOrdersFromSupabase(false);
    };

    window.addEventListener("storage", handleStorageUpdate);
    window.addEventListener(UPDATE_EVENT, handleCustomOrderUpdate);

    return () => {
      window.clearTimeout(initialLoadTimeout);
      window.clearInterval(interval);
      window.removeEventListener("storage", handleStorageUpdate);
      window.removeEventListener(UPDATE_EVENT, handleCustomOrderUpdate);
    };
  }, [loadOrdersFromSupabase]);

  // NOTIFICATION TIMER
  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice("");
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [notice]);

  // DYNAMIC RESTAURANT LIST - UNIQUE RESTAURANT IDs
  const restaurantOptions = useMemo(() => {
    const restaurantMap = new Map<
      string,
      { id: string; name: string }
    >();

    foods.forEach((food) => {
      restaurantMap.set(food.restaurantId, {
        id: food.restaurantId,
        name: food.restaurantName,
      });
    });

    return Array.from(restaurantMap.values()).sort(
      (a, b) => a.name.localeCompare(b.name)
    );
  }, [foods]);

  // FOOD FILTER
  const filteredFoods = useMemo(() => {
    return foods.filter((food) => {
      const matchesCategory =
        selectedCategory === "All" ||
        food.category === selectedCategory;

      const matchesSearch = food.name
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesRestaurant =
        selectedRestaurant === "All" ||
        food.restaurantId === selectedRestaurant;

      const matchesFoodType =
        selectedFoodType === "All" ||
        (selectedFoodType === "Veg" && food.isVeg === true) ||
        (selectedFoodType === "Non-Veg" && food.isVeg === false);

      const matchesCuisine =
        selectedCuisine === "All" ||
        food.cuisine === selectedCuisine;

      return (
        matchesCategory &&
        matchesSearch &&
        matchesRestaurant &&
        matchesFoodType &&
        matchesCuisine
      );
    });
  }, [
    foods,
    selectedCategory,
    search,
    selectedRestaurant,
    selectedFoodType,
    selectedCuisine,
  ]);

  // CART DETAILS
  const cartDetails = useMemo(() => {
    return cart
      .map((cartItem) => {
        const food = foods.find((item) => item.id === cartItem.id);

        if (!food) return null;

        return {
          ...food,
          quantity: cartItem.quantity,
        };
      })
      .filter((item) => item !== null);
  }, [cart, foods]);

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const cartTotal = cartDetails.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const selectedOrder = orders.find(
    (order) => order.id === selectedOrderId
  );

  // ADD TO CART
  function addToCart(foodId: string) {
    setCart((previousCart) => {
      const existing = previousCart.find(
        (item) => item.id === foodId
      );

      if (existing) {
        return previousCart.map((item) =>
          item.id === foodId
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...previousCart, { id: foodId, quantity: 1 }];
    });

    setNotice("Item added to cart successfully!");
  }

  // DECREASE QUANTITY
  function decreaseQuantity(foodId: string) {
    setCart((previousCart) =>
      previousCart
        .map((item) =>
          item.id === foodId
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  // INCREASE QUANTITY
  function increaseQuantity(foodId: string) {
    setCart((previousCart) =>
      previousCart.map((item) =>
        item.id === foodId
          ? { ...item, quantity: item.quantity + 1 }
          : item
      )
    );
  }

  // LOAD RAZORPAY SCRIPT
  async function loadRazorpayScript(): Promise<boolean> {
    if (window.Razorpay) return true;

    return new Promise((resolve) => {
      const existingScript = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      ) as HTMLScriptElement | null;

      if (existingScript) {
        if (existingScript.dataset.loaded === "true") {
          resolve(!!window.Razorpay);
          return;
        }

        existingScript.addEventListener(
          "load",
          () => resolve(!!window.Razorpay),
          { once: true }
        );

        existingScript.addEventListener("error", () => resolve(false), {
          once: true,
        });

        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";

      script.onload = () => {
        script.dataset.loaded = "true";
        resolve(!!window.Razorpay);
      };

      script.onerror = () => resolve(false);

      document.body.appendChild(script);
    });
  }

  // CLEAR CHECKOUT AFTER SUCCESSFUL ORDER
  function finishSuccessfulOrder(savedOrder: Order, method: "COD" | "ONLINE") {
    setOrders((previousOrders) => {
      const withoutDuplicate = previousOrders.filter(
        (order) => order.id !== savedOrder.id
      );

      return [savedOrder, ...withoutDuplicate];
    });

    setSelectedOrderId(savedOrder.id);
    setCart([]);
    setShowCheckout(false);
    setActiveSection("orders");

    setCustomerName("");
    setCustomerAddress("");
    setPaymentMethod("ONLINE");

    window.dispatchEvent(
      new CustomEvent(UPDATE_EVENT, {
        detail: { source: "customer" },
      })
    );

    setNotice(
      method === "ONLINE"
        ? "Payment successful! Order placed successfully! 🎉"
        : "Cash on Delivery order placed successfully! 🎉"
    );

    loadOrdersFromSupabase(false);
  }

  // SAVE COD ORDER TO SUPABASE
  async function saveCodOrder() {
    setIsPaying(true);

    try {
      const orderNumber = "TG" + Date.now().toString();

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_number: orderNumber,
          customer_name: customerName.trim(),
          phone: customerPhone.trim(),
          address: customerAddress.trim(),
          items: cartDetails.map((item) => ({
            dish_id: item.id,
            quantity: item.quantity,
          })),
          total_amount: cartTotal,
          payment_method: "COD",
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.order) {
        throw new Error(data.error || "Unable to save COD order.");
      }

      const savedOrder = mapDatabaseOrder(data.order as DatabaseOrder);

      finishSuccessfulOrder(savedOrder, "COD");
    } catch (error) {
      console.error("COD order error:", error);

      setNotice(
        error instanceof Error
          ? error.message
          : "Unable to place COD order. Please try again."
      );
    } finally {
      setIsPaying(false);
    }
  }

  // PLACE ORDER
  async function placeOrder() {
    if (isPaying) return;

    if (!customerName.trim()) {
      setNotice("Please enter your name.");
      return;
    }

    if (!/^[0-9]{10}$/.test(customerPhone.trim())) {
      setNotice("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!customerAddress.trim()) {
      setNotice("Please enter your delivery address.");
      return;
    }

    if (cartDetails.length === 0 || cartTotal <= 0) {
      setNotice("Your cart is empty.");
      return;
    }

    if (paymentMethod === "COD") {
      await saveCodOrder();
      return;
    }

    // RAZORPAY ONLINE PAYMENT
    setIsPaying(true);

    try {
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error("Unable to load Razorpay Checkout.");
      }

      const orderNumber = "TG" + Date.now().toString();

      const orderItems = cartDetails.map((item) => ({
        dish_id: item.id,
        quantity: item.quantity,
      }));

      const orderResponse = await fetch("/api/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: orderItems,
          currency: "INR",
        }),
      });

      const orderData = await orderResponse.json();

      if (
        !orderResponse.ok ||
        !orderData.success ||
        !orderData.order?.id ||
        !orderData.keyId
      ) {
        throw new Error(
          orderData.error || "Unable to create Razorpay order."
        );
      }

      let orderCreated = false;

      let verificationInProgress = false;

      const options = {
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: orderData.order.currency,
        name: "Twiggy Genie",
        description: "Food Order Payment",
        order_id: orderData.order.id,

        prefill: {
          name: customerName.trim(),
          contact: customerPhone.trim(),
        },

        theme: {
          color: "#ea580c",
        },

        handler: async (paymentResponse: RazorpayPaymentSuccess) => {
          if (orderCreated || verificationInProgress) return;
          verificationInProgress = true;

          try {
            const verifyResponse = await fetch("/api/payments/verify", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                order_number: orderNumber,
                customer_name: customerName.trim(),
                phone: customerPhone.trim(),
                address: customerAddress.trim(),
                items: orderItems,
                total_amount: cartTotal,

                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              }),
            });

            const verifyData = await verifyResponse.json();

            if (
              !verifyResponse.ok ||
              !verifyData.success ||
              !verifyData.order
            ) {
              throw new Error(
                verifyData.error || "Payment verification failed."
              );
            }

            orderCreated = true;

            const savedOrder = mapDatabaseOrder(
              verifyData.order as DatabaseOrder
            );

            finishSuccessfulOrder(savedOrder, "ONLINE");
          } catch (error) {
            console.error("Payment verification error:", error);

            setNotice(
              error instanceof Error
                ? error.message
                : "Payment verification failed. Please contact support."
            );
          } finally {
            verificationInProgress = false;
            setIsPaying(false);
          }
        },

        modal: {
          ondismiss: () => {
            setIsPaying(false);
            setNotice("Payment cancelled. Your order was not placed.");
          },
        },
      };

      const razorpay = new window.Razorpay(options);

      razorpay.on("payment.failed", (response: RazorpayPaymentFailure) => {
        console.error("Payment failed:", response.error);

        setIsPaying(false);
        setNotice("Payment failed. Please try again.");
      });

      razorpay.open();
    } catch (error) {
      console.error("Payment error:", error);

      setIsPaying(false);

      setNotice(
        error instanceof Error
          ? error.message
          : "Something went wrong with payment."
      );
    }
  }

  // AI CHAT
  async function sendMessage() {
    const message = chatInput.trim();

    if (!message || chatLoading) return;

    setChatMessages((previous) => [
      ...previous,
      { role: "user", text: message },
    ]);

    setChatInput("");
    setChatLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          menu: foods,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "AI request failed");
      }

      const reply =
        data.reply ||
        data.response ||
        data.message ||
        data.answer ||
        "Sorry, I could not understand. Please try again.";

      setChatMessages((previous) => [
        ...previous,
        { role: "assistant", text: String(reply) },
      ]);
    } catch (error) {
      console.error("Chat error:", error);

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: "Sorry! AI is temporarily unavailable. Please try again.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  // TRACK ORDER
  function trackOrder(order: Order) {
    setSelectedOrderId(order.id);
    setActiveSection("tracking");
  }

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4">
          <a href="#" className="text-2xl font-extrabold text-orange-600">
            🍽️ Twiggy Genie
          </a>

          <nav className="hidden items-center gap-6 md:flex">
            <button
              onClick={() => {
                setActiveSection("menu");
                setShowCheckout(false);
              }}
              className="font-semibold hover:text-orange-600"
            >
              Home
            </button>

            <button
              onClick={() => {
                setActiveSection("orders");
                setShowCheckout(false);
              }}
              className="font-semibold hover:text-orange-600"
            >
              My Orders
            </button>

            <button
              onClick={() => {
                setActiveSection("chat");
                setShowCheckout(false);
              }}
              className="font-semibold hover:text-orange-600"
            >
              AI Assistant
            </button>
          </nav>

          <button
            onClick={() => {
              setActiveSection("menu");
              setShowCheckout(true);
            }}
            className="rounded-full bg-orange-600 px-4 py-2 font-bold text-white hover:bg-orange-700"
          >
            🛒 {cartCount} | ₹{cartTotal}
          </button>
        </div>
      </header>

      {/* NOTIFICATION */}
      {notice && (
        <div className="fixed right-4 top-20 z-50 max-w-sm rounded-xl bg-green-600 px-5 py-3 font-semibold text-white shadow-lg">
          {notice}
        </div>
      )}

      {/* HERO */}
      <section className="bg-gradient-to-r from-orange-600 to-red-500 px-4 py-16 text-center text-white">
        <div className="mx-auto max-w-4xl">
          <p className="mb-3 text-lg font-semibold">
            Your AI Food Ordering Assistant
          </p>

          <h1 className="mb-5 text-4xl font-extrabold md:text-6xl">
            Hungry? Let Genie Find Your Food!
          </h1>

          <p className="mx-auto mb-7 max-w-2xl text-lg">
            Delicious food, amazing choices and smart AI-powered ordering.
          </p>

          <button
            onClick={() => {
              setActiveSection("menu");
              setShowCheckout(false);

              document.getElementById("food-menu")?.scrollIntoView({
                behavior: "smooth",
              });
            }}
            className="rounded-full bg-white px-8 py-3 font-bold text-orange-600 shadow-lg hover:bg-orange-50"
          >
            Explore Food →
          </button>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-7xl px-4 py-10">
        {/* FOOD MENU */}
        {activeSection === "menu" && !showCheckout && (
          <section id="food-menu">
            <div className="mb-8 text-center">
              <h2 className="text-3xl font-extrabold">
                🍴 Explore Our Food Menu
              </h2>

              <p className="mt-2 text-gray-500">
                Choose your favourite food and order now.
              </p>
            </div>

            <div className="mb-6 rounded-xl bg-orange-50 p-4">
              <div className="flex flex-wrap justify-between gap-3 text-sm font-semibold">
                <span>🍽️ Restaurants: {menuCounts.restaurants}</span>
                <span>🍽️ Available Dishes: {foods.length}</span>
                <span>🍱 Total Dishes: {menuCounts.dishes}</span>
              </div>

              {menuLoading && (
                <p className="mt-3 text-center font-semibold text-orange-700">
                  Loading delicious food from our restaurants...
                </p>
              )}

              {menuError && (
                <p className="mt-3 text-center font-semibold text-red-600">
                  {menuError}
                </p>
              )}
            </div>

            <div className="mb-6">
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="🔍 Search your favourite food..."
                className="w-full rounded-xl border bg-white px-5 py-3 outline-none focus:border-orange-500"
              />
            </div>

            {/* RESTAURANT FILTER */}
            <div className="mb-6">
              <label
                htmlFor="restaurant-filter"
                className="mb-2 block font-semibold text-gray-700"
              >
                Choose Restaurant
              </label>

              <select
                id="restaurant-filter"
                value={selectedRestaurant}
                onChange={(event) => setSelectedRestaurant(event.target.value)}
                className="w-full rounded-xl border bg-white px-5 py-3 outline-none focus:border-orange-500"
              >
                <option value="All">All Restaurants</option>

                {restaurantOptions.map((restaurant) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name}
                  </option>
                ))}
              </select>
            </div>

            {/* VEG / NON-VEG FILTER */}
            <div className="mb-6">
              <label className="mb-2 block font-semibold text-gray-700">
                Food Preference
              </label>

              <div className="flex flex-wrap gap-2">
                {["All", "Veg", "Non-Veg"].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedFoodType(type)}
                    className={`rounded-full px-5 py-2 font-semibold ${
                      selectedFoodType === type
                        ? "bg-green-600 text-white"
                        : "bg-white text-gray-700 shadow-sm hover:bg-green-50"
                    }`}
                  >
                    {type === "All" ? "All Food" : type}
                  </button>
                ))}
              </div>
            </div>

            {/* CUISINE FILTER */}
            <div className="mb-6">
              <label
                htmlFor="cuisine-filter"
                className="mb-2 block font-semibold text-gray-700"
              >
                Choose Cuisine
              </label>

              <select
                id="cuisine-filter"
                value={selectedCuisine}
                onChange={(event) => setSelectedCuisine(event.target.value)}
                className="w-full rounded-xl border bg-white px-5 py-3 outline-none focus:border-orange-500"
              >
                <option value="All">All Cuisines</option>

                {Array.from(
                  new Set(foods.map((food) => food.cuisine).filter(Boolean))
                )
                  .sort()
                  .map((cuisine) => (
                    <option key={cuisine} value={cuisine}>
                      {cuisine}
                    </option>
                  ))}
              </select>
            </div>

            {/* EXISTING CATEGORY FILTER */}
            <div className="mb-8 flex flex-wrap gap-2">
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full px-4 py-2 font-semibold ${
                    selectedCategory === category
                      ? "bg-orange-600 text-white"
                      : "bg-white text-gray-700 shadow-sm hover:bg-orange-100"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredFoods.map((food) => {
                const cartItem = cart.find(
                  (item) => item.id === food.id
                );

                return (
                  <div
                    key={food.id}
                    className="overflow-hidden rounded-2xl bg-white shadow-md transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="relative flex h-40 items-center justify-center overflow-hidden bg-orange-50">
                      <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
                        Image unavailable
                      </div>

                      {food.image_url && (
                        <img
                          src={food.image_url}
                          alt={food.name}
                          loading="lazy"
                          decoding="async"
                          className="relative z-10 h-full w-full object-cover"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      )}
                    </div>

                    <div className="p-5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                          {food.category}
                        </span>

                        <span className="text-sm font-bold text-green-600">
                          ⭐ {food.rating}
                        </span>
                      </div>

                      <h3 className="text-xl font-extrabold">
                        {food.name}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">

                        <span className="font-semibold text-gray-600">
                          🍽️ {food.restaurantName}
                        </span>

                        <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">
                          {food.cuisine}
                        </span>

                        <span className={`flex items-center gap-1 rounded-full px-3 py-1 font-bold ${food.isVeg ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                          <span className={`h-2 w-2 rounded-full ${food.isVeg ? "bg-green-600" : "bg-red-600"}`} />
                          {food.isVeg ? "VEG" : "NON-VEG"}
                        </span>

                      </div>

                      <p className="mt-2 min-h-10 text-sm text-gray-500">
                        {food.description}
                      </p>

                      <div className="mt-3 flex items-center justify-between text-sm text-gray-500">
                        <span>🕒 {food.time}</span>

                        <span className="text-xl font-extrabold text-gray-900">
                          ₹{food.price}
                        </span>
                      </div>

                      {cartItem ? (
                        <div className="mt-4 flex items-center justify-between rounded-xl bg-orange-50 p-2">
                          <button
                            onClick={() => decreaseQuantity(food.id)}
                            className="h-9 w-9 rounded-lg bg-white text-xl font-bold text-orange-600 shadow"
                          >
                            -
                          </button>

                          <span className="font-extrabold">
                            {cartItem.quantity}
                          </span>

                          <button
                            onClick={() => increaseQuantity(food.id)}
                            className="h-9 w-9 rounded-lg bg-orange-600 text-xl font-bold text-white"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(food.id)}
                          className="mt-4 w-full rounded-xl bg-orange-600 py-3 font-bold text-white hover:bg-orange-700"
                        >
                          + Add to Cart
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredFoods.length === 0 && (
              <p className="py-12 text-center text-lg text-gray-500">
                No food items found. Try another search.
              </p>
            )}
          </section>
        )}

        {/* CHECKOUT */}
        {showCheckout && (
          <section className="mx-auto max-w-3xl">
            <button
              onClick={() => setShowCheckout(false)}
              className="mb-5 font-semibold text-orange-600"
            >
              ← Back to Menu
            </button>

            <h2 className="mb-6 text-3xl font-extrabold">
              🛒 Your Shopping Cart
            </h2>

            {cartDetails.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center shadow">
                <p className="text-5xl">🛒</p>

                <h3 className="mt-4 text-xl font-bold">
                  Your cart is empty
                </h3>

                <button
                  onClick={() => setShowCheckout(false)}
                  className="mt-5 rounded-xl bg-orange-600 px-6 py-3 font-bold text-white"
                >
                  Explore Food
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {cartDetails.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm"
                    >
                      <div>
                        <h3 className="font-bold">
                          {item.emoji} {item.name}
                        </h3>

                        <p className="text-sm text-gray-500">
                          ₹{item.price} × {item.quantity}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => decreaseQuantity(item.id)}
                          className="h-8 w-8 rounded-lg bg-orange-100 font-bold text-orange-700"
                        >
                          -
                        </button>

                        <span className="font-bold">
                          {item.quantity}
                        </span>

                        <button
                          onClick={() => increaseQuantity(item.id)}
                          className="h-8 w-8 rounded-lg bg-orange-600 font-bold text-white"
                        >
                          +
                        </button>

                        <span className="ml-2 min-w-16 text-right font-bold">
                          ₹{item.price * item.quantity}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-2xl bg-white p-5 shadow">
                  <div className="flex justify-between text-xl font-extrabold">
                    <span>Order Total</span>

                    <span className="text-orange-600">
                      ₹{cartTotal}
                    </span>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl bg-white p-6 shadow">
                  <h3 className="mb-5 text-2xl font-extrabold">
                    🍱 Delivery Details
                  </h3>

                  <div className="mb-5 space-y-4">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(event) =>
                        setCustomerName(event.target.value)
                      }
                      placeholder="Customer Name"
                      className="w-full rounded-xl border px-4 py-3 outline-none focus:border-orange-500"
                    />

                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(event) =>
                        setCustomerPhone(
                          event.target.value.replace(/\D/g, "").slice(0, 10)
                        )
                      }
                      placeholder="10-digit Mobile Number"
                      maxLength={10}
                      className="w-full rounded-xl border px-4 py-3 outline-none focus:border-orange-500"
                    />

                    <textarea
                      value={customerAddress}
                      onChange={(event) =>
                        setCustomerAddress(event.target.value)
                      }
                      placeholder="Complete Delivery Address"
                      rows={4}
                      className="w-full rounded-xl border px-4 py-3 outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="mb-5">
                    <h3 className="mb-3 text-lg font-bold">
                      💳 Select Payment Method
                    </h3>

                    <label className="mb-3 flex cursor-pointer items-center gap-3 rounded-xl border p-4 hover:border-orange-500">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === "ONLINE"}
                        onChange={() => setPaymentMethod("ONLINE")}
                      />

                      <div>
                        <p className="font-bold">Online Payment</p>

                        <p className="text-sm text-gray-500">
                          Secure payment through Razorpay
                        </p>
                      </div>

                      <span className="ml-auto text-2xl">💳</span>
                    </label>

                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border p-4 hover:border-orange-500">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === "COD"}
                        onChange={() => setPaymentMethod("COD")}
                      />

                      <div>
                        <p className="font-bold">Cash on Delivery</p>

                        <p className="text-sm text-gray-500">
                          Pay when your food arrives
                        </p>
                      </div>

                      <span className="ml-auto text-2xl">💵</span>
                    </label>
                  </div>

                  <button
                    onClick={placeOrder}
                    disabled={isPaying}
                    className="w-full rounded-xl bg-green-600 py-4 text-lg font-extrabold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isPaying
                      ? "Processing Payment..."
                      : paymentMethod === "ONLINE"
                      ? `Pay ₹${cartTotal} & Place Order`
                      : `Place COD Order • ₹${cartTotal}`}
                  </button>

                  {paymentMethod === "ONLINE" && (
                    <p className="mt-3 text-center text-xs text-gray-500">
                      🔒 Secure payment powered by Razorpay
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* MY ORDERS */}
        {activeSection === "orders" && !showCheckout && (
          <section className="mx-auto max-w-4xl">
            <h2 className="mb-2 text-3xl font-extrabold">
              🍱 My Orders
            </h2>

            <p className="mb-7 text-gray-500">
              View your orders and check their delivery status.
            </p>

            {!ordersLoaded ? (
              <p className="rounded-xl bg-white p-6 text-center">
                Loading orders...
              </p>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center shadow">
                <p className="text-5xl">🍽️</p>

                <h3 className="mt-4 text-xl font-bold">
                  No orders yet
                </h3>

                <button
                  onClick={() => setActiveSection("menu")}
                  className="mt-5 rounded-xl bg-orange-600 px-6 py-3 font-bold text-white"
                >
                  Order Now
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl bg-white p-5 shadow-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm text-gray-500">
                          Order ID
                        </p>

                        <h3 className="text-lg font-extrabold">
                          {order.orderNumber}
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          {order.date}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-4 py-2 text-sm font-bold ${getStatusStyle(order.status)}`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="my-4 border-t" />

                    <div className="space-y-2">
                      {(order.items || []).map((item, index) => (
                        <div
                          key={`${order.id}-${index}`}
                          className="flex justify-between gap-3 text-sm"
                        >
                          <span>
                            {item.name} × {item.quantity}
                          </span>

                          <span className="font-semibold">
                            ₹{item.price * item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="my-4 border-t" />

                    <div className="flex justify-between font-extrabold">
                      <span>Order Total</span>

                      <span className="text-orange-600">
                        ₹{order.total}
                      </span>
                    </div>

                    <div className="mt-3 rounded-xl bg-gray-50 p-3 text-sm">
                      <p>
                        <strong>Payment Method:</strong>{" "}
                        {order.paymentMethod === "ONLINE"
                          ? "Online Payment"
                          : order.paymentMethod === "COD"
                          ? "Cash on Delivery"
                          : "Not specified"}
                      </p>

                      <p className="mt-1">
                        <strong>Payment Status:</strong>{" "}
                        {order.paymentStatus ||
                          (order.paymentMethod === "COD"
                            ? "PENDING"
                            : "Not specified")}
                      </p>

                      {order.paymentId && (
                        <p className="mt-1 break-all">
                          <strong>Payment ID:</strong> {order.paymentId}
                        </p>
                      )}
                    </div>

                    <p className="mt-3 text-sm text-gray-600">
                      <strong>Customer:</strong> {order.name}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      <strong>Mobile:</strong> {order.phone}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      <strong>Delivery Address:</strong> {order.address}
                    </p>

                    <button
                      onClick={() => trackOrder(order)}
                      className="mt-5 w-full rounded-xl bg-orange-600 py-3 font-bold text-white hover:bg-orange-700"
                    >
                      🚚 Track Order
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ORDER TRACKING */}
        {activeSection === "tracking" && !showCheckout && (
          <section className="mx-auto max-w-3xl">
            <h2 className="mb-6 text-3xl font-extrabold">
              🚚 Order Tracking
            </h2>

            {!selectedOrder ? (
              <div className="rounded-2xl bg-white p-8 text-center shadow">
                <p className="text-gray-500">
                  Please select an order from My Orders.
                </p>

                <button
                  onClick={() => setActiveSection("orders")}
                  className="mt-4 rounded-xl bg-orange-600 px-6 py-3 font-bold text-white"
                >
                  View My Orders
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-6 shadow-md">
                <p className="text-sm text-gray-500">
                  Order ID
                </p>

                <h3 className="mb-2 text-xl font-extrabold">
                  {selectedOrder.orderNumber}
                </h3>

                <p className="mb-8 text-sm text-gray-500">
                  Placed: {selectedOrder.date}
                </p>

                {selectedOrder.status === "Rejected" ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-7 text-center">
                    <div className="mb-4 text-6xl">âŒ</div>

                    <h3 className="text-2xl font-extrabold text-red-700">
                      Order Rejected
                    </h3>

                    <p className="mt-3 text-red-600">
                      Sorry! Your order has been rejected by the restaurant.
                    </p>

                    <p className="mt-3 font-bold text-red-700">
                      Current Status: Rejected
                    </p>
                  </div>
                ) : (
                  <div className="space-y-7">
                    {orderStatuses.map((status, index) => {
                      const currentIndex = orderStatuses.indexOf(
                        selectedOrder.status
                      );

                      const completed = index <= currentIndex;
                      const current = index === currentIndex;

                      return (
                        <div
                          key={status}
                          className="flex items-center gap-4"
                        >
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold ${
                              completed
                                ? "bg-green-600 text-white"
                                : "bg-gray-200 text-gray-500"
                            }`}
                          >
                            {completed ? "âœ“" : index + 1}
                          </div>

                          <div className="flex-1">
                            <p
                              className={`font-bold ${
                                completed
                                  ? "text-green-700"
                                  : "text-gray-400"
                              }`}
                            >
                              {status}
                            </p>

                            {current && (
                              <p className="mt-1 text-sm font-semibold text-orange-600">
                                Current Stage
                              </p>
                            )}

                            {completed && !current && (
                              <p className="mt-1 text-xs text-green-600">
                                Completed
                              </p>
                            )}
                          </div>

                          {current && (
                            <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                              Active
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div
                  className={`mt-8 rounded-xl p-4 ${
                    selectedOrder.status === "Rejected"
                      ? "bg-red-50"
                      : selectedOrder.status === "Delivered"
                      ? "bg-green-50"
                      : "bg-orange-50"
                  }`}
                >
                  <p
                    className={`font-bold ${
                      selectedOrder.status === "Rejected"
                        ? "text-red-700"
                        : selectedOrder.status === "Delivered"
                        ? "text-green-700"
                        : "text-orange-800"
                    }`}
                  >
                    Current Status: {selectedOrder.status}
                  </p>
                </div>

                <button
                  onClick={() => setActiveSection("orders")}
                  className="mt-5 w-full rounded-xl border border-orange-600 py-3 font-bold text-orange-600 hover:bg-orange-50"
                >
                  ← Back to My Orders
                </button>
              </div>
            )}
          </section>
        )}

        {/* AI CHAT */}
        {activeSection === "chat" && !showCheckout && (
          <section className="mx-auto max-w-3xl">
            <h2 className="mb-2 text-3xl font-extrabold">
              🤖 Twiggy Genie AI Assistant
            </h2>

            <p className="mb-6 text-gray-500">
              Ask me about food, menu items and recommendations.
            </p>

            <div className="flex h-[480px] flex-col rounded-2xl bg-white shadow-lg">
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {chatMessages.map((message, index) => (
                  <div
                    key={index}
                    className={`flex ${
                      message.role === "user"
                        ? "justify-end"
                        : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 ${
                        message.role === "user"
                          ? "bg-orange-600 text-white"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {message.text}
                    </div>
                  </div>
                ))}

                {chatLoading && (
                  <div className="text-sm text-gray-500">
                    Genie is thinking...
                  </div>
                )}
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  sendMessage();
                }}
                className="flex gap-2 border-t p-4"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Ask Genie anything..."
                  className="min-w-0 flex-1 rounded-xl border px-4 py-3 outline-none focus:border-orange-500"
                />

                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className="rounded-xl bg-orange-600 px-5 font-bold text-white disabled:opacity-50"
                >
                  Send
                </button>
              </form>
            </div>
          </section>
        )}

        {/* CART SUMMARY */}
        {activeSection === "menu" && !showCheckout && cartCount > 0 && (
          <div className="fixed bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2">
            <button
              onClick={() => setShowCheckout(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-green-600 px-6 py-4 font-extrabold text-white shadow-2xl hover:bg-green-700"
            >
              <span>🛒 View Cart ({cartCount} items)</span>
              <span>₹{cartTotal} • Checkout →</span>
            </button>
          </div>
        )}
      </div>

      {/* FOOTER */}
      <footer className="mt-12 bg-gray-900 px-4 py-8 text-center text-white">
        <h2 className="text-2xl font-extrabold text-orange-400">
          🍽️ Twiggy Genie
        </h2>

        <p className="mt-2 text-gray-300">
          Your AI-powered food ordering assistant.
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-5 text-sm">
          <button
            onClick={() => {
              setActiveSection("menu");
              setShowCheckout(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-orange-400"
          >
            Home
          </button>

          <button
            onClick={() => {
              setActiveSection("orders");
              setShowCheckout(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-orange-400"
          >
            My Orders
          </button>

          <button
            onClick={() => {
              setActiveSection("chat");
              setShowCheckout(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-orange-400"
          >
            AI Assistant
          </button>

          <a href="/admin" className="hover:text-orange-400">
            Admin Dashboard
          </a>
        </div>

        <p className="mt-6 text-xs text-gray-400">
          Â© 2026 Twiggy Genie. All rights reserved.
        </p>
      </footer>
    </main>
  );
}
