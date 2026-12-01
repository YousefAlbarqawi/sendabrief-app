import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/require-admin";
import { listPromoCodes } from "@/app/actions/list-promo-codes";
import { PromoCodesClient } from "@/features/admin/components/PromoCodesClient";

export const metadata: Metadata = { title: "Promo Codes | Admin" };

async function PromoCodesData(): Promise<JSX.Element> {
  if (!(await isAdmin())) {
    redirect("/dashboard");
  }

  const { codes = [], error } = await listPromoCodes();

  if (error) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {error}
      </p>
    );
  }

  return <PromoCodesClient initialCodes={codes} />;
}

export default function PromoCodesPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading…
        </p>
      }
    >
      <PromoCodesData />
    </Suspense>
  );
}
