"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminSessionShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const response = await fetch("/api/admin/logout", {
        method: "POST",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Logout failed. Please try again.");
      }

      router.replace("/admin-login");
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Logout failed");
      setLoggingOut(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={logout}
        disabled={loggingOut}
        className="fixed right-4 top-4 z-[100] rounded-xl bg-red-600 px-4 py-2 font-bold text-white shadow-lg hover:bg-red-700 disabled:opacity-60"
      >
        {loggingOut ? "Logging out..." : "Admin Logout"}
      </button>
      {children}
    </>
  );
}