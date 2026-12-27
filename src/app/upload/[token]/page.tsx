import React from "react";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { SupplierUploadClient } from "@/components/portal/supplier-upload-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Zero-Login Tier-2 Supplier Upload Portal",
  description:
    "Mobile-first Bangla/English compliance upload portal for Bangladesh Tier-2 dyeing, washing, spinning, and trims suppliers.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SupplierUploadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />
      <main className="flex-1">
        <SupplierUploadClient token={token} />
      </main>
      <SiteFooter />
    </div>
  );
}
