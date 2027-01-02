"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  MessageSquare,
  Calculator,
  Store,
  ShoppingBag,
  Receipt,
  Users,
  Package,
  ClipboardList,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ChevronDown,
  Check,
  BookOpen,
  BookUser,
  BedDouble,
  Briefcase,
  Building2,
  CakeSlice,
  Camera,
  Car,
  ChefHat,
  Factory,
  Gem,
  Globe,
  GraduationCap,
  Hammer,
  HeartPulse,
  Mail,
  Megaphone,
  Send,
  Share2,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Stethoscope,
  Truck,
  UtensilsCrossed,
} from "lucide-react";

import {
  invalidateActiveBusinessCache,
  useActiveBusinessRole,
} from "@/components/accounting/use-active-business-role";
import {
  getStoreTypeMeta,
  STORE_SECTORS,
  STORE_TYPES,
  type StoreSector,
  type StoreType,
} from "@/lib/accounting/store-types";

const STORAGE_KEY = "gluuu_sidebar_collapsed";
const STORAGE_EVENT = "gluuu:sidebar-collapsed";

function subscribeCollapsed(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getCollapsedServerSnapshot(): boolean {
  return false;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  children?: Array<{ href: string; label: string }>;
}

const ACCOUNTING_SUB_ITEMS: Array<{ href: string; label: string }> = [
  { href: "/accounting", label: "Overview" },
  { href: "/accounting/invoices", label: "Invoices" },
  { href: "/accounting/bills", label: "Bills" },
  { href: "/accounting/purchase-orders", label: "Purchase Orders" },
  { href: "/accounting/grns", label: "Goods Received (GRN)" },
  { href: "/accounting/expenses", label: "Expenses" },
  { href: "/accounting/payments", label: "Payments" },
  { href: "/accounting/customers", label: "Customers & Vendors" },
  { href: "/accounting/items", label: "Items & Stock" },
  { href: "/accounting/reports", label: "Reports" },
];

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/billing", label: "Counter Billing", icon: Receipt },
  { href: "/store/products", label: "Products", icon: Package },
  { href: "/accounting/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
  { href: "/store/orders", label: "Online Orders", icon: ShoppingBag },
  { href: "/store/design", label: "Store Design", icon: Store },
  {
    href: "/accounting",
    label: "Accounting",
    icon: Calculator,
    children: ACCOUNTING_SUB_ITEMS,
  },
  { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  { href: "/accounting/team", label: "Team & Roles", icon: Users },
  { href: "/accounting/settings", label: "Business Settings", icon: Settings },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, storeType: remoteStoreType } = useActiveBusinessRole();
  const isCollapsed = useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountingExpanded, setAccountingExpanded] = useState(true);
  const [sectorOpen, setSectorOpen] = useState(false);
  const [storeTypeOpen, setStoreTypeOpen] = useState(false);
  const [storeTypeOverride, setStoreTypeOverride] = useState<StoreType | null>(null);
  const [switchingStoreType, setSwitchingStoreType] = useState(false);
  const sectorRef = useRef<HTMLDivElement>(null);
  const storeTypeRef = useRef<HTMLDivElement>(null);
  const [newOrdersCount, setNewOrdersCount] = useState<number>(0);
  const [pendingInvitesCount, setPendingInvitesCount] = useState<number>(0);
  const [lowStockCount, setLowStockCount] = useState<number>(0);

  const activeStoreType = storeTypeOverride ?? remoteStoreType;
  const activeStoreMeta = getStoreTypeMeta(activeStoreType);
  const activeSector = activeStoreMeta.sector;
  const activeSectorMeta = STORE_SECTORS.find((s) => s.id === activeSector) ?? STORE_SECTORS[0];
  const visibleStoreTypes = STORE_TYPES.filter((s) => s.sector === activeSector);
  const canSwitchStoreType = role === "owner";

  useEffect(() => {
    if (!storeTypeOpen && !sectorOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (storeTypeRef.current && !storeTypeRef.current.contains(e.target as Node)) {
        setStoreTypeOpen(false);
      }
      if (sectorRef.current && !sectorRef.current.contains(e.target as Node)) {
        setSectorOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStoreTypeOpen(false);
        setSectorOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [storeTypeOpen, sectorOpen]);

  const handleSelectSector = async (nextSector: StoreSector) => {
    setSectorOpen(false);
    if (!canSwitchStoreType || nextSector === activeSector) return;
    const firstInSector = STORE_TYPES.find((s) => s.sector === nextSector);
    if (firstInSector) {
      await handleSelectStoreType(firstInSector.id);
    }
  };

  const handleSelectStoreType = async (nextType: StoreType) => {
    setStoreTypeOpen(false);
    if (!canSwitchStoreType || nextType === activeStoreType || switchingStoreType) return;
    setStoreTypeOverride(nextType);
    setSwitchingStoreType(true);
    try {
      const res = await fetch("/api/accounting/settings/store-type", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeType: nextType }),
      });
      if (!res.ok) {
        setStoreTypeOverride(null);
        return;
      }
      invalidateActiveBusinessCache();
      window.dispatchEvent(new CustomEvent("gluuu:store-type-changed", { detail: nextType }));
      router.refresh();
    } catch {
      setStoreTypeOverride(null);
    } finally {
      setSwitchingStoreType(false);
    }
  };

  useEffect(() => {
    let active = true;
    const fetchCount = () => {
      fetch("/api/store/orders?status=new&pageSize=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { newCount?: number } | null) => {
          if (active && typeof d?.newCount === "number") {
            setNewOrdersCount(d.newCount);
          }
        })
        .catch(() => {});
      fetch("/api/team/invites/my", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { invites?: unknown[] } | null) => {
          if (active && Array.isArray(d?.invites)) {
            setPendingInvitesCount(d.invites.length);
          }
        })
        .catch(() => {});
      fetch("/api/store/products", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { lowStockCount?: number } | null) => {
          if (active && typeof d?.lowStockCount === "number") {
            setLowStockCount(d.lowStockCount);
          }
        })
        .catch(() => {});
    };
    fetchCount();
    const onInvitesUpdated = () => fetchCount();
    window.addEventListener("gluuu:invites-updated", onInvitesUpdated);
    const timer = window.setInterval(fetchCount, 30_000);
    return () => {
      active = false;
      window.removeEventListener("gluuu:invites-updated", onInvitesUpdated);
      window.clearInterval(timer);
    };
  }, [pathname]);

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {}
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const isRouteActive = (href: string) => {
    if (href === "/accounting") {
      return (
        pathname === "/accounting" ||
        (pathname.startsWith("/accounting/") &&
          !pathname.startsWith("/accounting/team") &&
          !pathname.startsWith("/accounting/purchase-orders") &&
          !pathname.startsWith("/accounting/settings"))
      );
    }
    if (href === "/store/design") {
      return pathname === "/store" || pathname.startsWith("/store/design");
    }
    if (href === "/marketing" || href === "/hr") {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const apparelNav: NavItem[] =
    activeStoreType === "apparel"
      ? [{ href: "/apparel", label: "Apparel Hub", icon: Shirt }]
      : [];
  const groceryNav: NavItem[] =
    activeStoreType === "grocery"
      ? [{ href: "/grocery", label: "Grocery Hub", icon: ShoppingBasket }]
      : [];
  const electronicsNav: NavItem[] =
    activeStoreType === "electronics"
      ? [{ href: "/electronics", label: "Electronics Hub", icon: Smartphone }]
      : [];
  const hardwareNav: NavItem[] =
    activeStoreType === "hardware"
      ? [{ href: "/hardware", label: "Hardware Hub", icon: Hammer }]
      : [];
  const jewelleryNav: NavItem[] =
    activeStoreType === "jewellery"
      ? [{ href: "/jewellery", label: "Jewellery Hub", icon: Gem }]
      : [];
  const bookstoreNav: NavItem[] =
    activeStoreType === "bookstore"
      ? [{ href: "/bookstore", label: "Bookstore Hub", icon: BookOpen }]
      : [];
  const restaurantNav: NavItem[] =
    activeStoreType === "restaurant"
      ? [{ href: "/restaurant", label: "Restaurant Hub", icon: UtensilsCrossed }]
      : [];
  const bakeryNav: NavItem[] =
    activeStoreType === "bakery"
      ? [{ href: "/bakery", label: "Bakery Hub", icon: CakeSlice }]
      : [];
  const cateringNav: NavItem[] =
    activeStoreType === "catering"
      ? [{ href: "/catering", label: "Catering Hub", icon: ChefHat }]
      : [];
  const hotelNav: NavItem[] =
    activeStoreType === "hotel"
      ? [{ href: "/hotel", label: "Hotel Front Desk", icon: BedDouble }]
      : [];
  const pharmacyNav: NavItem[] =
    activeStoreType === "pharmacy"
      ? [{ href: "/pharmacy", label: "Pharmacy Hub", icon: HeartPulse }]
      : [];
  const clinicNav: NavItem[] =
    activeStoreType === "clinic"
      ? [{ href: "/clinic", label: "Clinic & Lab Hub", icon: Stethoscope }]
      : [];
  const servicesNav: NavItem[] =
    activeStoreType === "services"
      ? [{ href: "/services", label: "Services Hub", icon: Briefcase }]
      : [];
  const garageNav: NavItem[] =
    activeStoreType === "garage"
      ? [{ href: "/garage", label: "Auto Garage Hub", icon: Car }]
      : [];
  const wholesaleNav: NavItem[] =
    activeStoreType === "wholesale"
      ? [{ href: "/wholesale", label: "Wholesale Hub", icon: Package }]
      : [];
  const eximNav: NavItem[] =
    activeStoreType === "exim"
      ? [{ href: "/exim", label: "Import / Export Hub", icon: Globe }]
      : [];
  const manufacturingNav: NavItem[] =
    activeStoreType === "manufacturing"
      ? [{ href: "/manufacturing", label: "Manufacturing Hub", icon: Factory }]
      : [];
  const educationNav: NavItem[] =
    activeStoreType === "education"
      ? [{ href: "/education", label: "Education & NGO Hub", icon: GraduationCap }]
      : [];
  const logisticsNav: NavItem[] =
    activeStoreType === "logistics"
      ? [{ href: "/logistics", label: "Logistics & LR Hub", icon: Truck }]
      : [];
  const realestateNav: NavItem[] =
    activeStoreType === "realestate"
      ? [{ href: "/realestate", label: "Real Estate & Rent Hub", icon: Building2 }]
      : [];
  const isMarketingSuite = pathname.startsWith("/marketing");
  const isHrSuite = pathname.startsWith("/hr");

  const MARKETING_NAV: NavItem[] = [
    { href: "/marketing", label: "Overview", icon: Megaphone },
    { href: "/marketing/website", label: "Website", icon: Globe },
    { href: "/marketing/whatsapp", label: "WhatsApp", icon: MessageSquare },
    { href: "/marketing/instagram", label: "Instagram", icon: Camera },
    { href: "/marketing/facebook", label: "Facebook", icon: Share2 },
    { href: "/marketing/gmail", label: "Gmail", icon: Mail },
    { href: "/marketing/contacts", label: "Contacts", icon: BookUser },
    { href: "/marketing/outbox", label: "Outbox & Logs", icon: Send },
    { href: "/settings", label: "Business Settings", icon: Settings },
  ];

  const HR_NAV: NavItem[] = [
    { href: "/hr", label: "Overview", icon: Users },
    { href: "/marketing/outbox", label: "Outbox & Logs", icon: Send },
    { href: "/settings", label: "Business Settings", icon: Settings },
  ];

  const accountingItems: NavItem[] = [
    ...NAV_ITEMS,
    ...apparelNav,
    ...groceryNav,
    ...electronicsNav,
    ...hardwareNav,
    ...jewelleryNav,
    ...bookstoreNav,
    ...restaurantNav,
    ...bakeryNav,
    ...cateringNav,
    ...hotelNav,
    ...pharmacyNav,
    ...clinicNav,
    ...servicesNav,
    ...garageNav,
    ...wholesaleNav,
    ...eximNav,
    ...manufacturingNav,
    ...educationNav,
    ...logisticsNav,
    ...realestateNav,
  ].filter((item) => {
    if (item.href === "/billing") {
      return role === "owner" || role === "accountant" || role === "cashier";
    }
    if (role === "cashier") {
      return item.href === "/dashboard" || item.href === "/billing";
    }
    return true;
  });

  const activeItems: NavItem[] = isMarketingSuite
    ? MARKETING_NAV
    : isHrSuite
      ? HR_NAV
      : accountingItems;

  const isChildActive = (href: string) => {
    if (href === "/accounting") return pathname === "/accounting";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderStoreTypeSelector = (collapsed: boolean) => {
    const ActiveIcon =
      activeStoreType === "apparel"
        ? Shirt
        : activeStoreType === "grocery"
          ? ShoppingBasket
          : activeStoreType === "electronics"
            ? Smartphone
            : activeStoreType === "hardware"
              ? Hammer
              : activeStoreType === "jewellery"
                ? Gem
                : activeStoreType === "bookstore"
                  ? BookOpen
                  : activeStoreType === "restaurant"
                    ? UtensilsCrossed
                    : activeStoreType === "bakery"
                      ? CakeSlice
                      : activeStoreType === "catering"
                        ? ChefHat
                        : activeStoreType === "hotel"
                          ? BedDouble
                          : activeStoreType === "pharmacy"
                      ? HeartPulse
                      : activeStoreType === "clinic"
                        ? Stethoscope
                        : activeStoreType === "services"
                        ? Briefcase
                        : activeStoreType === "garage"
                          ? Car
                          : activeStoreType === "wholesale"
                          ? Package
                          : activeStoreType === "exim"
                            ? Globe
                            : activeStoreType === "manufacturing"
                            ? Factory
                            : activeStoreType === "education"
                              ? GraduationCap
                              : activeStoreType === "logistics"
                                ? Truck
                                : activeStoreType === "realestate"
                                  ? Building2
                                  : Store;
    if (collapsed) {
      return (
        <div className="px-2 py-2 border-b border-[var(--border-subtle)] flex justify-center">
          <button
            type="button"
            onClick={toggleCollapsed}
            title={`Store Type: ${activeStoreMeta.label}`}
            aria-label={`Store Type: ${activeStoreMeta.label}`}
            className="w-9 h-8 flex items-center justify-center rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#6B5B7B] text-[#6B5B7B] transition-colors cursor-pointer"
          >
            <ActiveIcon className="w-4 h-4" />
          </button>
        </div>
      );
    }

    return (
      <div className="px-2.5 py-2 border-b border-[var(--border-subtle)] space-y-2">
        {/* Main Sector Dropdown */}
        <div ref={sectorRef} className="relative">
          <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Business Sector
          </div>
          <button
            type="button"
            onClick={() => canSwitchStoreType && setSectorOpen((v) => !v)}
            disabled={!canSwitchStoreType || switchingStoreType}
            aria-expanded={sectorOpen}
            aria-label="Select business sector"
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left transition-colors ${
              canSwitchStoreType
                ? "hover:border-[#6B5B7B] cursor-pointer"
                : "opacity-85 cursor-default"
            }`}
          >
            <span className="text-xs font-medium text-[var(--text-main)] truncate">
              {activeSectorMeta.label}
            </span>
            {canSwitchStoreType && (
              <ChevronDown
                className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                  sectorOpen ? "rotate-180" : ""
                }`}
              />
            )}
          </button>

          {sectorOpen && canSwitchStoreType && (
            <div className="absolute left-0 right-0 top-[calc(100%+2px)] z-50 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1 space-y-0.5">
              {STORE_SECTORS.map((sec) => {
                const isSelected = sec.id === activeSector;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => void handleSelectSector(sec.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] text-left text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                        : "text-[var(--text-main)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B]"
                    }`}
                  >
                    <span className="truncate">{sec.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Store Type Dropdown */}
        <div ref={storeTypeRef} className="relative">
          <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Store Type
          </div>
          <button
            type="button"
            onClick={() => canSwitchStoreType && setStoreTypeOpen((v) => !v)}
            disabled={!canSwitchStoreType || switchingStoreType}
            aria-expanded={storeTypeOpen}
            aria-label="Select store type"
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left transition-colors ${
              canSwitchStoreType
                ? "hover:border-[#6B5B7B] cursor-pointer"
                : "opacity-85 cursor-default"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <ActiveIcon className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
              <span className="text-xs font-medium text-[var(--text-main)] truncate">
                {activeStoreMeta.label}
              </span>
            </span>
            {canSwitchStoreType && (
              <ChevronDown
                className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
                  storeTypeOpen ? "rotate-180" : ""
                }`}
              />
            )}
          </button>

          {storeTypeOpen && canSwitchStoreType && (
            <div className="absolute left-0 right-0 top-[calc(100%+2px)] z-50 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1 space-y-0.5">
              {visibleStoreTypes.map((st) => {
                const Icon =
                  st.id === "apparel"
                    ? Shirt
                    : st.id === "grocery"
                      ? ShoppingBasket
                      : st.id === "electronics"
                        ? Smartphone
                        : st.id === "hardware"
                          ? Hammer
                          : st.id === "jewellery"
                            ? Gem
                            : st.id === "bookstore"
                              ? BookOpen
                              : st.id === "restaurant"
                                ? UtensilsCrossed
                                : st.id === "bakery"
                                  ? CakeSlice
                                  : st.id === "catering"
                                    ? ChefHat
                                    : st.id === "hotel"
                                      ? BedDouble
                                      : st.id === "pharmacy"
                                  ? HeartPulse
                                  : st.id === "clinic"
                                    ? Stethoscope
                                    : st.id === "services"
                                    ? Briefcase
                                    : st.id === "garage"
                                      ? Car
                                      : st.id === "wholesale"
                                      ? Package
                                      : st.id === "exim"
                                        ? Globe
                                        : st.id === "manufacturing"
                                        ? Factory
                                        : st.id === "education"
                                          ? GraduationCap
                                          : st.id === "logistics"
                                            ? Truck
                                            : st.id === "realestate"
                                              ? Building2
                                              : Store;
                const isSelected = st.id === activeStoreType;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => void handleSelectStoreType(st.id)}
                    className={`w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-[2px] text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                        : "text-[var(--text-main)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B]"
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium truncate">{st.label}</span>
                          <span
                            className={`px-1 py-0.2 text-[9px] font-mono uppercase rounded-[2px] ${
                              st.badge === "Active"
                                ? "bg-[#F2C14E]/25 text-[#28282E] dark:text-[#F2C14E]"
                                : "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                            }`}
                          >
                            {st.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
                          {st.description}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 p-2 space-y-1 overflow-y-auto" aria-label="App sections">
      {activeItems.map((item) => {
        const hasChildren = Boolean(!collapsed && item.children && item.children.length > 0);
        const active = hasChildren ? false : isRouteActive(item.href);
        const parentHighlighted = hasChildren && isRouteActive(item.href);
        const Icon = item.icon;
        const dynamicBadge =
          item.href === "/store/orders" && newOrdersCount > 0
            ? String(newOrdersCount)
            : item.href === "/accounting/team" && pendingInvitesCount > 0
              ? String(pendingInvitesCount)
              : item.href === "/store/products" && lowStockCount > 0
                ? "i"
                : item.badge;
        const hasAlertDot =
          (item.href === "/store/orders" && newOrdersCount > 0) ||
          (item.href === "/accounting/team" && pendingInvitesCount > 0) ||
          (item.href === "/store/products" && lowStockCount > 0);
        return (
          <div key={item.href} className="space-y-0.5">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => setAccountingExpanded((v) => !v)}
                className={`w-full relative flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-[2px] transition-all duration-150 cursor-pointer ${
                  parentHighlighted
                    ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    accountingExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
            ) : (
              <Link
                href={item.href}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                className={`relative flex items-center ${
                  collapsed ? "justify-center px-2" : "justify-between px-2.5"
                } py-2 text-xs font-medium rounded-[2px] transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? "bg-[#6B5B7B] text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="relative shrink-0">
                    <Icon className="w-4 h-4" />
                    {collapsed && hasAlertDot && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#F2C14E]" />
                    )}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && dynamicBadge && (
                  <span
                    title={
                      item.href === "/store/products" && lowStockCount > 0
                        ? `${lowStockCount} product${lowStockCount === 1 ? "" : "s"} low on stock`
                        : undefined
                    }
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-medium tracking-wider rounded-[2px] shrink-0 ${
                      item.href === "/store/products" && lowStockCount > 0
                        ? "bg-[#F2C14E] text-[#28282E] font-bold lowercase"
                        : active || item.href === "/store/orders" || item.href === "/accounting/team"
                          ? "bg-[#F2C14E] text-[#28282E] uppercase"
                          : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] uppercase"
                    }`}
                  >
                    {dynamicBadge}
                  </span>
                )}
              </Link>
            )}

            {hasChildren && accountingExpanded && item.children && (
              <div className="ml-4 pl-2.5 border-l border-[var(--border-subtle)] space-y-0.5 py-0.5">
                {item.children.map((child) => {
                  const childActive = isChildActive(child.href);
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      onClick={onNavigate}
                      className={`block px-2 py-1.5 text-[11px] font-medium rounded-[2px] transition-colors ${
                        childActive
                          ? "bg-[#6B5B7B] text-white"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                      }`}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile Hamburger Trigger Bar */}
      <div className="md:hidden shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4 text-[#6B5B7B]" />
          <span>Sections</span>
        </button>
        <span className="text-[11px] font-mono text-[var(--text-muted)]">
          {activeItems.find((item) => isRouteActive(item.href))?.label || "Workspace"}
        </span>
      </div>

      {/* Desktop Persistent Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] select-none ${
          isCollapsed ? "w-14" : "w-56"
        }`}
      >
        <div
          className={`h-11 px-2.5 border-b border-[var(--border-subtle)] flex items-center ${
            isCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!isCollapsed && (
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Workspace
            </span>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {!isMarketingSuite && !isHrSuite && renderStoreTypeSelector(isCollapsed)}
        {renderNavLinks(isCollapsed)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] shadow-2xl flex flex-col animate-pop-in select-none">
            <div className="h-12 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Workspace
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[#6B5B7B] transition-colors cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {!isMarketingSuite && !isHrSuite && renderStoreTypeSelector(false)}
            {renderNavLinks(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}
    </>
  );
}
