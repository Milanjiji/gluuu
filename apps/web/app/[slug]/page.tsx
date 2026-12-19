import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import { ClassicStoreTemplate } from "@/components/store/classic-store-template";
import { getPublicStoreBySlug } from "@/lib/store/store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const store = await getPublicStoreBySlug(slug);
  if (!store) {
    return { title: "Store not found" };
  }
  return {
    title: store.storeName,
    description: store.heroSubtitle || store.storeName,
    openGraph: {
      title: store.storeName,
      description: store.heroSubtitle || store.storeName,
      images: store.heroImageUrl ? [{ url: store.heroImageUrl }] : undefined,
    },
  };
}

async function PublicStoreContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let previewBusinessId: string | null = null;
  try {
    const ctx = await resolveBusinessContext();
    previewBusinessId = ctx?.businessId ?? null;
  } catch {
    previewBusinessId = null;
  }

  // First try cached published lookup; if missing and user is logged in, allow unpublished preview for that business
  let store = await getPublicStoreBySlug(slug);
  if (!store && previewBusinessId) {
    store = await getPublicStoreBySlug(slug, { previewBusinessId });
  }
  if (!store) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col">
      {!store.isPublished ? (
        <div className="bg-[#FEF9EC] border-b border-[#F2C14E] px-4 py-2 text-center text-xs font-medium text-[#28282E]">
          Preview mode — this store is unpublished. Only you can see this.
        </div>
      ) : null}
      <ClassicStoreTemplate
        slug={store.slug}
        storeName={store.storeName}
        heroImageUrl={store.heroImageUrl}
        heroTitle={store.heroTitle}
        heroSubtitle={store.heroSubtitle}
        primaryButtonLabel={store.primaryButtonLabel}
        secondaryButtonLabel={store.secondaryButtonLabel}
        whatsappNumber={store.whatsappNumber}
        productsHeading={store.productsHeading}
        products={store.products}
        ordersEnabled={store.ordersEnabled}
        codEnabled={store.codEnabled}
        upiEnabled={store.upiEnabled}
        minOrderPaise={store.minOrderPaise}
      />
    </div>
  );
}

export default function PublicStorePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F9] text-xs text-[#6B5B7B]">
          Loading store...
        </div>
      }
    >
      <PublicStoreContent params={params} />
    </Suspense>
  );
}
