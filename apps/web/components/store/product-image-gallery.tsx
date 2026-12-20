"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images, Package, X } from "lucide-react";

interface ProductImageGalleryProps {
  name: string;
  imageUrl: string | null;
  imageUrls?: string[];
  inStock: boolean;
  priceFormatted: string;
  description: string | null;
}

export function ProductImageGallery({
  name,
  imageUrl,
  imageUrls = [],
  inStock,
  priceFormatted,
  description,
}: ProductImageGalleryProps) {
  const photos = imageUrls.length > 0 ? imageUrls : imageUrl ? [imageUrl] : [];
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowRight" && photos.length > 1) {
        setActiveIdx((i) => (i + 1) % photos.length);
      }
      if (e.key === "ArrowLeft" && photos.length > 1) {
        setActiveIdx((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, photos.length]);

  return (
    <>
      <div
        onClick={() => {
          if (photos.length > 0) {
            setActiveIdx(0);
            setOpen(true);
          }
        }}
        className={`aspect-[4/3] w-full bg-[#F4F0F7] flex items-center justify-center overflow-hidden relative ${
          photos.length > 0 ? "cursor-pointer group" : ""
        }`}
      >
        {photos[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photos[0]}
            alt={name}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <Package className="w-8 h-8 text-[#6B5B7B]/40" />
        )}

        {photos.length > 1 && (
          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] bg-[#28282E]/85 text-white inline-flex items-center gap-1">
            <Images className="w-3 h-3" />
            <span>{photos.length} photos</span>
          </span>
        )}

        {!inStock ? (
          <span className="absolute top-2 right-2 px-2 py-0.5 text-[11px] font-medium rounded-[2px] bg-[#28282E] text-[#F2C14E]">
            Out of stock
          </span>
        ) : null}
      </div>

      {open && photos.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E3E0E8] rounded-[2px] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E3E0E8]">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-[#28282E] truncate">{name}</h4>
                <p className="text-xs font-mono font-semibold text-[#6B5B7B]">{priceFormatted}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[#6B5B7B] hover:text-[#28282E] cursor-pointer"
                aria-label="Close gallery"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full bg-[#F4F0F7] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photos[activeIdx] ?? photos[0]}
                alt={`${name} photo ${activeIdx + 1}`}
                className="w-full h-full object-contain"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i - 1 + photos.length) % photos.length)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-[2px] bg-[#28282E]/80 text-white hover:bg-[#28282E] cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i + 1) % photos.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-[2px] bg-[#28282E]/80 text-white hover:bg-[#28282E] cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {photos.length > 1 && (
              <div className="flex items-center gap-2 px-4 py-2.5 border-t border-[#E3E0E8] overflow-x-auto bg-[#F8F7F9]">
                {photos.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`w-14 h-14 shrink-0 rounded-[2px] overflow-hidden border-2 cursor-pointer ${
                      idx === activeIdx ? "border-[#6B5B7B]" : "border-[#E3E0E8] opacity-75"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`${name} thumb ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {description && (
              <div className="px-4 py-3 border-t border-[#E3E0E8] text-xs text-[#555562] leading-relaxed">
                {description}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
