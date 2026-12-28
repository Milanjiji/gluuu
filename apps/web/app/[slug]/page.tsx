import React, { Suspense } from "react";
import type { Metadata } from "next";
import Script from "next/script";
import { notFound } from "next/navigation";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import { ClassicStoreTemplate } from "@/components/store/classic-store-template";
import { StoreLeadFooter } from "@/components/store/store-lead-footer";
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
  const title = store.seoTitle || store.storeName;
  const description = store.seoDescription || store.heroSubtitle || store.storeName;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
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
      {store.gaMeasurementId && /^[A-Z0-9-]+$/i.test(store.gaMeasurementId) ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${store.gaMeasurementId}`}
            strategy="afterInteractive"
          />
          <Script id={`ga4-${store.slug}`} strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${store.gaMeasurementId}');`}
          </Script>
        </>
      ) : null}
      {store.metaPixelId && /^\d+$/.test(store.metaPixelId) ? (
        <Script id={`fb-pixel-${store.slug}`} strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${store.metaPixelId}');fbq('track','PageView');`}
        </Script>
      ) : null}
      {!store.isPublished ? (
        <div className="bg-[#FEF9EC] border-b border-[#F2C14E] px-4 py-2 text-center text-xs font-medium text-[#28282E]">
          Draft preview — your store is saved, but hidden from customers until you publish it in Store Design.
        </div>
      ) : null}
      {store.announcementEnabled && store.announcementText ? (
        <div className="bg-[#28282E] text-[#F2C14E] px-4 py-2 text-center text-xs font-medium">
          {store.announcementText}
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
      <StoreLeadFooter
        slug={store.slug}
        storeName={store.storeName}
        leadCaptureEnabled={store.leadCaptureEnabled}
        instagramUrl={store.instagramUrl}
        facebookUrl={store.facebookUrl}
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
