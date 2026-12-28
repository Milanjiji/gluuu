"use client";

import React from "react";
import {
  buildStoreWhatsAppUrl,
  type PublicStoreProduct,
} from "@/lib/store/store-math";
import { PublicStoreInteractive } from "@/components/store/public-store-cart";
import {
  normalizeStoreTemplateId,
  type StoreTemplateId,
} from "@/lib/store/store-templates";
import {
  type EditableStoreField,
  type TemplateRendererProps,
} from "@/components/store/templates/template-shared";
import { AtelierTemplate } from "@/components/store/templates/atelier-template";
import { BazaarTemplate } from "@/components/store/templates/bazaar-template";
import { MonolithTemplate } from "@/components/store/templates/monolith-template";

export type { EditableStoreField };

export interface ClassicStoreTemplateProps {
  slug?: string;
  storeName: string;
  heroImageUrl: string | null;
  heroTitle: string;
  heroSubtitle: string | null;
  primaryButtonLabel: string;
  secondaryButtonLabel: string;
  whatsappNumber: string | null;
  productsHeading: string;
  products: PublicStoreProduct[];
  isPreview?: boolean;
  ordersEnabled?: boolean;
  codEnabled?: boolean;
  upiEnabled?: boolean;
  minOrderPaise?: number;
  templateStyle?: StoreTemplateId | string;
  announcementText?: string | null;
  announcementEnabled?: boolean;
  editable?: boolean;
  onFieldChange?: (field: EditableStoreField, value: string) => void;
  onHeroUpload?: (file: File) => void;
  uploadingHero?: boolean;
}

export function ClassicStoreTemplate({
  slug = "",
  storeName,
  heroImageUrl,
  heroTitle,
  heroSubtitle,
  primaryButtonLabel,
  secondaryButtonLabel,
  whatsappNumber,
  productsHeading,
  products,
  isPreview = false,
  ordersEnabled = false,
  codEnabled = true,
  upiEnabled = false,
  minOrderPaise = 0,
  templateStyle = "atelier",
  announcementText = "",
  announcementEnabled = false,
  editable = false,
  onFieldChange,
  onHeroUpload,
  uploadingHero = false,
}: ClassicStoreTemplateProps) {
  const waUrl = buildStoreWhatsAppUrl(whatsappNumber, storeName);
  const interactiveOrders = Boolean(ordersEnabled && !isPreview && slug);
  const resolvedStyle = normalizeStoreTemplateId(templateStyle);

  const renderTemplate = (cartHelpers?: TemplateRendererProps["cartHelpers"]) => {
    const rendererProps: TemplateRendererProps = {
      slug,
      storeName,
      heroImageUrl,
      heroTitle,
      heroSubtitle,
      primaryButtonLabel,
      secondaryButtonLabel,
      whatsappNumber,
      productsHeading,
      products,
      isPreview,
      interactiveOrders,
      cartHelpers,
      waUrl,
      announcementText,
      announcementEnabled,
      editable,
      onFieldChange,
      onHeroUpload,
      uploadingHero,
    };

    if (resolvedStyle === "bazaar") return <BazaarTemplate {...rendererProps} />;
    if (resolvedStyle === "monolith") return <MonolithTemplate {...rendererProps} />;
    return <AtelierTemplate {...rendererProps} />;
  };

  if (!interactiveOrders) {
    return renderTemplate();
  }

  return (
    <PublicStoreInteractive
      slug={slug}
      storeName={storeName}
      ordersEnabled={ordersEnabled}
      codEnabled={codEnabled}
      upiEnabled={upiEnabled}
      minOrderPaise={minOrderPaise}
      products={products}
    >
      {(helpers) => renderTemplate(helpers)}
    </PublicStoreInteractive>
  );
}
