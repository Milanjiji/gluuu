"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowRight, LogIn } from "lucide-react";

export function HomeAuthButton() {
  const { status } = useSession();

  if (status === "authenticated") {
    return (
      <Link
        href="/dashboard"
        className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
      >
        <span>Dashboard</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    );
  }

  return (
    <Link
      href="/login"
      className="px-3.5 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
    >
      <LogIn className="w-3.5 h-3.5" />
      <span>Sign In</span>
    </Link>
  );
}
