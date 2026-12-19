import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, XCircle } from "lucide-react";
import { getPublicStoreOrderByToken } from "@/lib/store/store-orders";

export const metadata: Metadata = {
  title: "Order Status",
  robots: {
    index: false,
    follow: false,
  },
};

async function PublicOrderStatusContent({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const order = await getPublicStoreOrderByToken(slug, token);
  if (!order) {
    notFound();
  }

  const isNegative = order.status === "rejected" || order.status === "cancelled";

  return (
    <div className="min-h-screen bg-[#F8F7F9] text-[#28282E] py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href={`/${encodeURIComponent(order.slug)}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5B7B] hover:text-[#28282E]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {order.storeName}</span>
          </Link>
          <span className="text-xs font-mono text-[#6B5B7B]">
            {new Date(order.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </span>
        </div>

        <div className="bg-white border border-[#E3E0E8] rounded-[2px] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E3E0E8] pb-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#6B5B7B]">
                {order.storeName}
              </p>
              <h1 className="text-xl font-semibold text-[#28282E] mt-0.5">
                Order {order.orderNumber}
              </h1>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-xs font-medium ${
                isNegative
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : order.status === "new"
                  ? "bg-[#FEF9EC] text-[#28282E] border border-[#F2C14E]"
                  : "bg-[#F4F0F7] text-[#6B5B7B] border border-[#6B5B7B]/30"
              }`}
            >
              {isNegative ? (
                <XCircle className="w-3.5 h-3.5" />
              ) : order.status === "new" ? (
                <Clock className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{order.statusLabel}</span>
            </span>
          </div>

          {order.rejectReason ? (
            <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700">
              Reason: {order.rejectReason}
            </div>
          ) : null}

          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B5B7B]">
              Items
            </h2>
            <div className="border border-[#E3E0E8] rounded-[2px] divide-y divide-[#E3E0E8]">
              {order.lines.map((line) => (
                <div
                  key={line.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#28282E]">{line.name}</p>
                    <p className="text-[11px] font-mono text-[#6B5B7B]">
                      {line.quantity} × ₹{line.unitPriceFormatted}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-[#28282E]">
                    ₹{line.lineTotalFormatted}
                  </span>
                </div>
              ))}
              <div className="px-4 py-3 bg-[#F8F7F9] flex items-center justify-between text-xs font-semibold">
                <span>Total</span>
                <span className="font-mono text-sm">₹{order.totalFormatted}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-[2px] border border-[#E3E0E8] space-y-1 text-xs">
              <p className="font-semibold text-[#28282E]">Delivery details</p>
              <p className="text-[#555562]">{order.customerName}</p>
              <p className="text-[#555562]">
                {[order.shippingAddress, order.city, order.pincode].filter(Boolean).join(", ")}
              </p>
              {order.note ? (
                <p className="text-[#6B5B7B] pt-1">Note: {order.note}</p>
              ) : null}
            </div>

            <div className="p-4 rounded-[2px] border border-[#E3E0E8] space-y-1 text-xs">
              <p className="font-semibold text-[#28282E]">Payment</p>
              <p className="text-[#555562]">
                {order.paymentMethod === "upi" ? "UPI Transfer" : "Cash on Delivery"}
              </p>
              {order.paymentMethod === "upi" && order.upiId ? (
                <p className="text-[#28282E] font-mono">UPI ID: {order.upiId}</p>
              ) : null}
              {order.paymentInstructions ? (
                <p className="text-[#555562] pt-1">{order.paymentInstructions}</p>
              ) : null}
            </div>
          </div>

          {order.orderNote ? (
            <div className="p-3 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-xs text-[#28282E]">
              {order.orderNote}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function PublicOrderStatusPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F9] text-xs text-[#6B5B7B]">
          Loading order...
        </div>
      }
    >
      <PublicOrderStatusContent params={params} />
    </Suspense>
  );
}
