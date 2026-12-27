import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAdminAuthenticated } from "@/lib/adminAuth";
import AdminSessionShell from "./AdminSessionShell";

async function AdminAuthBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  // Defer authentication and Date.now() until request time.
  await connection();

  const authenticated = await isAdminAuthenticated();

  if (!authenticated) {
    redirect("/admin-login");
  }

  return <AdminSessionShell>{children}</AdminSessionShell>;
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center">
          <p className="font-semibold text-slate-600">
            Verifying admin session...
          </p>
        </main>
      }
    >
      <AdminAuthBoundary>{children}</AdminAuthBoundary>
    </Suspense>
  );
}