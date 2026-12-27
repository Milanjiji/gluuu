"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  BedDouble,
  BookUser,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface HotelRoom {
  id: string;
  room_number: string;
  floor: string;
  room_type: string;
  nightly_rate: number;
  extra_bed_rate: number;
  max_guests: number;
  gst_rate: number;
  status: "available" | "occupied" | "dirty" | "maintenance";
  amenities: string | null;
  active_stay_id?: string | null;
  active_booking_number?: string | null;
  active_guest_name?: string | null;
  active_check_out_date?: string | null;
}

interface HotelStay {
  id: string;
  booking_number: string;
  room_id: string;
  room_number: string;
  room_type: string;
  floor: string;
  guest_name: string;
  guest_phone: string | null;
  guest_email: string | null;
  id_proof_type: string | null;
  id_proof_number: string | null;
  booking_source?: string | null;
  company_name?: string | null;
  company_gstin?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  adults: number;
  children: number;
  extra_beds: number;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  nightly_rate: number;
  extra_bed_rate: number;
  gst_rate: number;
  advance_paid: number;
  folio_payments: number;
  total_paid: number;
  room_subtotal: number;
  room_gst: number;
  incidentals_subtotal: number;
  incidentals_gst: number;
  gross_total: number;
  balance_due: number;
  payment_mode: string | null;
  status: "reserved" | "checked_in" | "checked_out" | "cancelled" | "no_show";
  notes: string | null;
}

interface FolioItem {
  id: string;
  stay_id: string;
  category: string;
  description: string;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  amount: number;
  is_payment: boolean;
  payment_mode: string | null;
  posted_at: string;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function tomorrowISO() {
  return new Date(Date.now() + 86400000).toISOString().slice(0, 10);
}

export default function HotelFrontDeskPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"stays" | "folio" | "rooms" | "housekeeping" | "register">("stays");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [stays, setStays] = useState<HotelStay[]>([]);
  const [selectedStayId, setSelectedStayId] = useState<string>("");
  const [folioItems, setFolioItems] = useState<FolioItem[]>([]);
  const [loadingFolio, setLoadingFolio] = useState(false);

  // New Room form
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState("1st Floor");
  const [roomType, setRoomType] = useState("Deluxe");
  const [nightlyRate, setNightlyRate] = useState("2500");
  const [extraBedRate, setExtraBedRate] = useState("500");
  const [maxGuests, setMaxGuests] = useState("2");
  const [gstRate, setGstRate] = useState("12");
  const [amenities, setAmenities] = useState("AC, Wi-Fi, Breakfast");
  const [savingRoom, setSavingRoom] = useState(false);

  // New Stay / Walk-in form
  const [stayRoomId, setStayRoomId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [idProofType, setIdProofType] = useState("Aadhaar");
  const [idProofNumber, setIdProofNumber] = useState("");
  const [bookingSource, setBookingSource] = useState("Walk-In");
  const [companyName, setCompanyName] = useState("");
  const [companyGstin, setCompanyGstin] = useState("");
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [extraBeds, setExtraBeds] = useState("0");
  const [checkInDate, setCheckInDate] = useState(todayISO);
  const [checkOutDate, setCheckOutDate] = useState(tomorrowISO);
  const [advancePaid, setAdvancePaid] = useState("0");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [stayNotes, setStayNotes] = useState("");
  const [savingStay, setSavingStay] = useState(false);

  // Folio entry form
  const [folioCategory, setFolioCategory] = useState<
    "room_service" | "minibar" | "laundry" | "spa" | "transport" | "misc" | "payment"
  >("room_service");
  const [folioDesc, setFolioDesc] = useState("");
  const [folioQty, setFolioQty] = useState("1");
  const [folioPrice, setFolioPrice] = useState("");
  const [folioGst, setFolioGst] = useState("5");
  const [folioPayMode, setFolioPayMode] = useState("UPI");
  const [savingFolio, setSavingFolio] = useState(false);

  // Housekeeping filter
  const [hkFilter, setHkFilter] = useState<"all" | "dirty" | "available" | "occupied" | "maintenance">("all");

  // Front Desk stays filter
  const [stayFilter, setStayFilter] = useState<
    "all" | "checked_in" | "arriving_today" | "departing_today" | "reserved" | "checked_out"
  >("all");

  // Checkout settlement modal state
  const [checkoutTarget, setCheckoutTarget] = useState<HotelStay | null>(null);
  const [checkoutAmount, setCheckoutAmount] = useState("0");
  const [checkoutMode, setCheckoutMode] = useState("Cash");
  const [checkoutCreateInvoice, setCheckoutCreateInvoice] = useState(true);

  // Room transfer modal state
  const [transferTarget, setTransferTarget] = useState<HotelStay | null>(null);
  const [transferRoomId, setTransferRoomId] = useState("");

  // Extend / Edit stay modal state
  const [editTarget, setEditTarget] = useState<HotelStay | null>(null);
  const [editCheckOutDate, setEditCheckOutDate] = useState("");
  const [editExtraBeds, setEditExtraBeds] = useState("0");
  const [editNightlyRate, setEditNightlyRate] = useState("0");

  // Edit room tariff modal state
  const [editRoomTarget, setEditRoomTarget] = useState<HotelRoom | null>(null);
  const [editRoomType, setEditRoomType] = useState("Deluxe");
  const [editRoomRate, setEditRoomRate] = useState("0");
  const [editRoomExtraBed, setEditRoomExtraBed] = useState("0");
  const [editRoomGst, setEditRoomGst] = useState("12");

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [rRes, sRes] = await Promise.all([
        fetch("/api/accounting/hotel/rooms"),
        fetch("/api/accounting/hotel/stays"),
      ]);
      const rJson = await rRes.json();
      const sJson = await sRes.json();
      if (rJson.success) {
        setRooms(rJson.rooms || []);
        if (!stayRoomId && rJson.rooms?.length) {
          const avail = (rJson.rooms as HotelRoom[]).find((rm) => rm.status === "available");
          setStayRoomId((avail ?? rJson.rooms[0]).id);
        }
      }
      if (sJson.success) {
        setStays(sJson.stays || []);
        if (!selectedStayId && sJson.stays?.length) {
          const active = (sJson.stays as HotelStay[]).find((st) => st.status === "checked_in");
          setSelectedStayId((active ?? sJson.stays[0]).id);
        }
      }
    } catch {
      setError("Failed to load hotel data");
    } finally {
      setLoading(false);
    }
  }

  async function loadFolio(stayId: string) {
    if (!stayId) {
      setFolioItems([]);
      return;
    }
    setLoadingFolio(true);
    try {
      const res = await fetch(`/api/accounting/hotel/folio?stayId=${encodeURIComponent(stayId)}`);
      const json = await res.json();
      if (json.success) {
        setFolioItems(json.items || []);
      }
    } finally {
      setLoadingFolio(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [rRes, sRes] = await Promise.all([
          fetch("/api/accounting/hotel/rooms"),
          fetch("/api/accounting/hotel/stays"),
        ]);
        const rJson = await rRes.json();
        const sJson = await sRes.json();
        if (!active) return;
        if (rJson.success) {
          const rmList = (rJson.rooms || []) as HotelRoom[];
          setRooms(rmList);
          if (rmList.length) {
            const avail = rmList.find((rm) => rm.status === "available");
            setStayRoomId((prev) => prev || (avail ?? rmList[0]).id);
          }
        }
        if (sJson.success) {
          const stList = (sJson.stays || []) as HotelStay[];
          setStays(stList);
          if (stList.length) {
            const activeStay = stList.find((st) => st.status === "checked_in");
            setSelectedStayId((prev) => prev || (activeStay ?? stList[0]).id);
          }
        }
      } catch {
        if (active) setError("Failed to load hotel data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedStayId) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/accounting/hotel/folio?stayId=${encodeURIComponent(selectedStayId)}`);
        const json = await res.json();
        if (active && json.success) {
          setFolioItems(json.items || []);
        }
      } finally {
        if (active) setLoadingFolio(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedStayId]);

  const kpis = useMemo(() => {
    const totalRooms = rooms.length;
    const available = rooms.filter((r) => r.status === "available").length;
    const occupied = rooms.filter((r) => r.status === "occupied").length;
    const dirty = rooms.filter((r) => r.status === "dirty").length;
    const inHouse = stays.filter((s) => s.status === "checked_in").length;
    const pendingBalance = stays
      .filter((s) => s.status === "checked_in" || s.status === "reserved")
      .reduce((acc, s) => acc + Math.max(0, s.balance_due), 0);
    return { totalRooms, available, occupied, dirty, inHouse, pendingBalance };
  }, [rooms, stays]);

  const selectedStay = useMemo(
    () => stays.find((s) => s.id === selectedStayId) ?? null,
    [stays, selectedStayId]
  );

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!roomNumber.trim()) return;
    setSavingRoom(true);
    setError(null);
    try {
      const res = await fetch("/api/accounting/hotel/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomNumber: roomNumber.trim(),
          floor: floor.trim() || "Ground",
          roomType: roomType.trim() || "Deluxe",
          nightlyRate: Number(nightlyRate) || 0,
          extraBedRate: Number(extraBedRate) || 0,
          maxGuests: Number(maxGuests) || 2,
          gstRate: Number(gstRate) || 0,
          amenities: amenities.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Could not create room");
        return;
      }
      setRoomNumber("");
      await loadAll();
    } finally {
      setSavingRoom(false);
    }
  }

  async function handleRoomStatus(id: string, status: HotelRoom["status"]) {
    setError(null);
    const res = await fetch("/api/accounting/hotel/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not update room status");
      return;
    }
    await loadAll();
  }

  async function handleDeleteRoom(id: string) {
    setError(null);
    const res = await fetch(`/api/accounting/hotel/rooms?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not delete room");
      return;
    }
    await loadAll();
  }

  async function handleCreateStay(immediateCheckIn: boolean) {
    if (!stayRoomId || !guestName.trim()) {
      setError("Please select a room and enter guest name");
      return;
    }
    setSavingStay(true);
    setError(null);
    try {
      const res = await fetch("/api/accounting/hotel/stays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: stayRoomId,
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim() || null,
          idProofType,
          idProofNumber: idProofNumber.trim() || null,
          bookingSource,
          companyName: companyName.trim() || null,
          companyGstin: companyGstin.trim() || null,
          adults: Number(adults) || 1,
          children: Number(children) || 0,
          extraBeds: Number(extraBeds) || 0,
          checkInDate,
          checkOutDate,
          advancePaid: Number(advancePaid) || 0,
          paymentMode,
          immediateCheckIn,
          notes: stayNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to create booking");
        return;
      }
      setGuestName("");
      setGuestPhone("");
      setIdProofNumber("");
      setCompanyName("");
      setCompanyGstin("");
      setAdvancePaid("0");
      setStayNotes("");
      await loadAll();
      if (json.stay?.id) {
        setSelectedStayId(json.stay.id);
      }
    } finally {
      setSavingStay(false);
    }
  }

  async function handleStayAction(
    id: string,
    action: "check_in" | "cancel" | "no_show" | "transfer_room",
    extra?: { newRoomId?: string }
  ) {
    setError(null);
    const res = await fetch("/api/accounting/hotel/stays", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, ...extra }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Action failed");
      return;
    }
    await loadAll();
  }

  async function handleConfirmCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutTarget) return;
    setError(null);
    const res = await fetch("/api/accounting/hotel/stays", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "check_out",
        id: checkoutTarget.id,
        settlementAmount: Number(checkoutAmount) || 0,
        paymentMode: checkoutMode,
        createInvoice: checkoutCreateInvoice,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Check-out failed");
      return;
    }
    setCheckoutTarget(null);
    await loadAll();
    if (selectedStayId) void loadFolio(selectedStayId);
  }

  async function handleConfirmTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!transferTarget || !transferRoomId) return;
    await handleStayAction(transferTarget.id, "transfer_room", { newRoomId: transferRoomId });
    setTransferTarget(null);
  }

  async function handleConfirmEditStay(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setError(null);
    const res = await fetch("/api/accounting/hotel/stays", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_stay",
        id: editTarget.id,
        checkOutDate: editCheckOutDate,
        extraBeds: Number(editExtraBeds) || 0,
        nightlyRate: Number(editNightlyRate) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not update stay");
      return;
    }
    setEditTarget(null);
    await loadAll();
  }

  async function handleConfirmEditRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!editRoomTarget) return;
    setError(null);
    const res = await fetch("/api/accounting/hotel/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editRoomTarget.id,
        roomType: editRoomType,
        nightlyRate: Number(editRoomRate) || 0,
        extraBedRate: Number(editRoomExtraBed) || 0,
        gstRate: Number(editRoomGst) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not update room");
      return;
    }
    setEditRoomTarget(null);
    await loadAll();
  }

  async function handleAddFolioItem(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStayId || !folioDesc.trim()) return;
    setSavingFolio(true);
    setError(null);
    const isPayment = folioCategory === "payment";
    try {
      const res = await fetch("/api/accounting/hotel/folio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stayId: selectedStayId,
          category: folioCategory,
          description: folioDesc.trim(),
          quantity: isPayment ? 1 : Number(folioQty) || 1,
          unitPrice: Number(folioPrice) || 0,
          gstRate: isPayment ? 0 : Number(folioGst) || 0,
          isPayment,
          paymentMode: isPayment ? folioPayMode : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Could not post folio item");
        return;
      }
      setFolioDesc("");
      setFolioPrice("");
      setFolioQty("1");
      await Promise.all([loadAll(), loadFolio(selectedStayId)]);
    } finally {
      setSavingFolio(false);
    }
  }

  async function handleDeleteFolioItem(id: string) {
    setError(null);
    const res = await fetch(`/api/accounting/hotel/folio?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await Promise.all([loadAll(), loadFolio(selectedStayId)]);
    }
  }

  const filteredRooms = useMemo(() => {
    if (hkFilter === "all") return rooms;
    return rooms.filter((r) => r.status === hkFilter);
  }, [rooms, hkFilter]);

  const filteredStays = useMemo(() => {
    const today = todayISO();
    if (stayFilter === "all") return stays;
    if (stayFilter === "arriving_today") {
      return stays.filter((s) => s.status === "reserved" && s.check_in_date === today);
    }
    if (stayFilter === "departing_today") {
      return stays.filter((s) => s.status === "checked_in" && s.check_out_date <= today);
    }
    return stays.filter((s) => s.status === stayFilter);
  }, [stays, stayFilter]);

  const statusPill = (status: string) => {
    if (status === "available" || status === "checked_in")
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    if (status === "occupied" || status === "reserved")
      return "bg-[#6B5B7B]/15 text-[#6B5B7B] dark:text-[#b7a5ca] border-[#6B5B7B]/30";
    if (status === "dirty")
      return "bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] border-[#F2C14E]/40";
    if (status === "maintenance" || status === "cancelled")
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    return "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30";
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <BedDouble className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Hotel &amp; Homestay Front Desk
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Rooms, reservations, check-in/out, housekeeping &amp; guest folios
              {storeType !== "hotel" ? " (Switch Store Type to Hotels for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          {(
            [
              { id: "stays", label: "Front Desk & Stays", icon: KeyRound },
              { id: "folio", label: "Room Folio", icon: Receipt },
              { id: "rooms", label: "Rooms & Tariff", icon: BedDouble },
              { id: "housekeeping", label: "Housekeeping", icon: Sparkles },
              { id: "register", label: "Guest Register", icon: BookUser },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] transition-colors cursor-pointer ${
                  tab === t.id
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          { label: "Total Rooms", val: String(kpis.totalRooms) },
          { label: "Available", val: String(kpis.available), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Occupied", val: String(kpis.occupied), tone: "text-[#6B5B7B]" },
          { label: "Needs Cleaning", val: String(kpis.dirty), tone: "text-[#DFAC37]" },
          { label: "In-House Guests", val: String(kpis.inHouse) },
          { label: "Pending Folios", val: formatINR(kpis.pendingBalance), tone: "text-[#F2C14E]" },
        ].map((k) => (
          <div
            key={k.label}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3"
          >
            <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
              {k.label}
            </div>
            <div className={`text-lg font-semibold mt-0.5 ${k.tone || "text-[var(--text-main)]"}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs px-3 py-2 rounded-[2px]">
          {error}
        </div>
      )}

      {/* TAB 1: FRONT DESK & STAYS */}
      {tab === "stays" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Booking / Walk-in Form */}
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit">
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              New Reservation / Walk-In
            </h2>

            {rooms.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] space-y-2 py-2">
                <p>No rooms added yet. Add your first room in the Rooms &amp; Tariff tab.</p>
                <button
                  type="button"
                  onClick={() => setTab("rooms")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium text-xs cursor-pointer"
                >
                  Go to Rooms &amp; Tariff
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Room *</label>
                  <select
                    value={stayRoomId}
                    onChange={(e) => setStayRoomId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] text-[var(--text-main)]"
                  >
                    {rooms.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        Room {rm.room_number} ({rm.room_type}) — {formatINR(rm.nightly_rate)}/night [{rm.status}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Guest Name *</label>
                    <input
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Arjun Nair"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Phone</label>
                    <input
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">ID Proof Type</label>
                    <select
                      value={idProofType}
                      onChange={(e) => setIdProofType(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    >
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="Passport">Passport</option>
                      <option value="Driving License">Driving License</option>
                      <option value="Voter ID">Voter ID</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">ID Number</label>
                    <input
                      value={idProofNumber}
                      onChange={(e) => setIdProofNumber(e.target.value)}
                      placeholder="XXXX-XXXX-1234"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Booking Source</label>
                  <select
                    value={bookingSource}
                    onChange={(e) => setBookingSource(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    <option value="Walk-In">Walk-In</option>
                    <option value="Direct Call">Direct Call / Website</option>
                    <option value="MakeMyTrip / Goibibo">MakeMyTrip / Goibibo</option>
                    <option value="Booking.com / Airbnb">Booking.com / Airbnb</option>
                    <option value="Corporate">Corporate / Travel Agent</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Company (B2B)</label>
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Company GSTIN</label>
                    <input
                      value={companyGstin}
                      onChange={(e) => setCompanyGstin(e.target.value.toUpperCase())}
                      placeholder="29ABCDE1234F1Z5"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Check-In</label>
                    <input
                      type="date"
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Check-Out</label>
                    <input
                      type="date"
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Adults</label>
                    <input
                      type="number"
                      min={1}
                      value={adults}
                      onChange={(e) => setAdults(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Children</label>
                    <input
                      type="number"
                      min={0}
                      value={children}
                      onChange={(e) => setChildren(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Extra Beds</label>
                    <input
                      type="number"
                      min={0}
                      value={extraBeds}
                      onChange={(e) => setExtraBeds(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Advance Paid (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={advancePaid}
                      onChange={(e) => setAdvancePaid(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Special Requests / Notes</label>
                  <input
                    value={stayNotes}
                    onChange={(e) => setStayNotes(e.target.value)}
                    placeholder="Early check-in, airport pickup..."
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingStay}
                    onClick={() => void handleCreateStay(false)}
                    className="py-2 px-3 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white font-medium cursor-pointer disabled:opacity-50"
                  >
                    Reserve Room
                  </button>
                  <button
                    type="button"
                    disabled={savingStay}
                    onClick={() => void handleCreateStay(true)}
                    className="py-2 px-3 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer disabled:opacity-50"
                  >
                    Walk-In Check-In
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Stays List */}
          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#6B5B7B]" />
                Bookings &amp; In-House Guests ({filteredStays.length})
              </h2>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "checked_in", label: "In-House" },
                    { id: "arriving_today", label: "Arriving Today" },
                    { id: "departing_today", label: "Departing Today" },
                    { id: "reserved", label: "Reserved" },
                    { id: "checked_out", label: "Checked Out" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStayFilter(f.id)}
                    className={`px-2 py-1 text-[11px] rounded-[2px] cursor-pointer border ${
                      stayFilter === f.id
                        ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading stays...</p>
            ) : filteredStays.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No stays match this filter.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredStays.map((st) => (
                  <div
                    key={st.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                          {st.booking_number}
                        </span>
                        <span className="text-sm font-medium text-[var(--text-main)]">
                          {st.guest_name}
                        </span>
                        {st.booking_source && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                            {st.booking_source}
                          </span>
                        )}
                        {st.company_gstin && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] font-mono">
                            GSTIN: {st.company_gstin}
                          </span>
                        )}
                        {st.guest_phone && (
                          <span className="text-xs text-[var(--text-muted)]">{st.guest_phone}</span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${statusPill(
                          st.status
                        )}`}
                      >
                        {st.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[var(--text-muted)]">
                      <div>
                        <span className="block text-[10px] uppercase">Room</span>
                        <span className="text-[var(--text-main)] font-medium">
                          {st.room_number} ({st.room_type})
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Dates ({st.nights}N)</span>
                        <span className="text-[var(--text-main)]">
                          {st.check_in_date} → {st.check_out_date}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Gross Total</span>
                        <span className="text-[var(--text-main)] font-medium">
                          {formatINR(st.gross_total)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Balance Due</span>
                        <span
                          className={`font-semibold ${
                            st.balance_due > 0 ? "text-[#DFAC37]" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {formatINR(st.balance_due)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStayId(st.id);
                          setTab("folio");
                        }}
                        className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 text-[var(--text-main)] cursor-pointer flex items-center gap-1"
                      >
                        <Receipt className="w-3 h-3" />
                        Open Folio
                      </button>

                      {st.status === "reserved" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleStayAction(st.id, "check_in")}
                            className="px-2.5 py-1 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" />
                            Check In
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStayAction(st.id, "no_show")}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#DFAC37] cursor-pointer"
                          >
                            No-Show
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStayAction(st.id, "cancel")}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {(st.status === "reserved" || st.status === "checked_in") && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const avail = rooms.find((r) => r.status === "available" && r.id !== st.room_id);
                              setTransferTarget(st);
                              setTransferRoomId(avail?.id ?? "");
                            }}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 text-[var(--text-main)] cursor-pointer flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditTarget(st);
                              setEditCheckOutDate(st.check_out_date);
                              setEditExtraBeds(String(st.extra_beds));
                              setEditNightlyRate(String(st.nightly_rate));
                            }}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 text-[var(--text-main)] cursor-pointer flex items-center gap-1"
                          >
                            <CalendarClock className="w-3 h-3" />
                            Extend / Edit
                          </button>
                        </>
                      )}

                      {st.status === "checked_in" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutTarget(st);
                            setCheckoutAmount(String(st.balance_due));
                            setCheckoutMode("UPI");
                            setCheckoutCreateInvoice(true);
                          }}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#28282E] text-white hover:bg-[#3D3D47] font-medium cursor-pointer flex items-center gap-1"
                        >
                          <LogOut className="w-3 h-3" />
                          Check Out
                        </button>
                      )}

                      {st.invoice_id && (
                        <Link
                          href={`/accounting/invoices/${st.invoice_id}`}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] hover:bg-[#6B5B7B]/25 font-medium flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {st.invoice_number || "View Invoice"}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ROOM FOLIO & INCIDENTALS */}
      {tab === "folio" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Select Guest Stay</h2>
            <select
              value={selectedStayId}
              onChange={(e) => setSelectedStayId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            >
              {stays.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.booking_number} — {st.guest_name} (Rm {st.room_number}) [{st.status}]
                </option>
              ))}
            </select>

            {selectedStay && (
              <form onSubmit={handleAddFolioItem} className="space-y-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
                <h3 className="font-semibold text-[var(--text-main)]">Post Charge or Payment</h3>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Entry Type</label>
                  <select
                    value={folioCategory}
                    onChange={(e) =>
                      setFolioCategory(
                        e.target.value as
                          | "room_service"
                          | "minibar"
                          | "laundry"
                          | "spa"
                          | "transport"
                          | "misc"
                          | "payment"
                      )
                    }
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    <option value="room_service">Room Service / Dining</option>
                    <option value="minibar">Mini-Bar</option>
                    <option value="laundry">Laundry</option>
                    <option value="spa">Spa / Wellness</option>
                    <option value="transport">Airport / Cab</option>
                    <option value="misc">Misc / Early Check-In</option>
                    <option value="payment">Payment Received (-)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Description *</label>
                  <input
                    required
                    value={folioDesc}
                    onChange={(e) => setFolioDesc(e.target.value)}
                    placeholder={
                      folioCategory === "payment" ? "Part payment / Advance" : "e.g. Dinner Thali x2"
                    }
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {folioCategory !== "payment" && (
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Qty</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={folioQty}
                        onChange={(e) => setFolioQty(e.target.value)}
                        className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                      />
                    </div>
                  )}
                  <div className={folioCategory === "payment" ? "col-span-2" : ""}>
                    <label className="block text-[var(--text-muted)] mb-1">
                      {folioCategory === "payment" ? "Amount (₹)" : "Unit Price (₹)"}
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={folioPrice}
                      onChange={(e) => setFolioPrice(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  {folioCategory === "payment" ? (
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Mode</label>
                      <select
                        value={folioPayMode}
                        onChange={(e) => setFolioPayMode(e.target.value)}
                        className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                      >
                        <option value="UPI">UPI</option>
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">GST %</label>
                      <input
                        type="number"
                        min="0"
                        max="28"
                        value={folioGst}
                        onChange={(e) => setFolioGst(e.target.value)}
                        className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingFolio}
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  {folioCategory === "payment" ? "Record Payment" : "Post to Room Folio"}
                </button>
              </form>
            )}
          </div>

          {/* Folio Sheet */}
          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4">
            {!selectedStay ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                Select or create a stay to view its Room Folio.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-mono text-[#6B5B7B] font-semibold">
                      FOLIO • {selectedStay.booking_number}
                    </div>
                    <h2 className="text-base font-semibold text-[var(--text-main)]">
                      {selectedStay.guest_name} — Room {selectedStay.room_number} ({selectedStay.room_type})
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {selectedStay.check_in_date} to {selectedStay.check_out_date} ({selectedStay.nights} nights)
                      {selectedStay.id_proof_number
                        ? ` • ${selectedStay.id_proof_type}: ${selectedStay.id_proof_number}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Folio
                  </button>
                </div>

                {/* Folio Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] text-left">
                        <th className="py-2">Item / Charge</th>
                        <th className="py-2 text-right">Qty</th>
                        <th className="py-2 text-right">Rate</th>
                        <th className="py-2 text-right">GST</th>
                        <th className="py-2 text-right">Amount</th>
                        <th className="py-2 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      <tr>
                        <td className="py-2 font-medium text-[var(--text-main)]">
                          Room Tariff ({selectedStay.room_type} #{selectedStay.room_number})
                          {selectedStay.extra_beds > 0
                            ? ` + ${selectedStay.extra_beds} Extra Bed`
                            : ""}
                        </td>
                        <td className="py-2 text-right">{selectedStay.nights} N</td>
                        <td className="py-2 text-right">
                          {formatINR(
                            selectedStay.nightly_rate +
                              selectedStay.extra_beds * selectedStay.extra_bed_rate
                          )}
                        </td>
                        <td className="py-2 text-right">{selectedStay.gst_rate}%</td>
                        <td className="py-2 text-right font-medium">
                          {formatINR(selectedStay.room_subtotal + selectedStay.room_gst)}
                        </td>
                        <td />
                      </tr>

                      {selectedStay.advance_paid > 0 && (
                        <tr className="text-emerald-600 dark:text-emerald-400">
                          <td className="py-2">
                            Advance Deposit ({selectedStay.payment_mode || "Cash"})
                          </td>
                          <td className="py-2 text-right">1</td>
                          <td className="py-2 text-right">-{formatINR(selectedStay.advance_paid)}</td>
                          <td className="py-2 text-right">—</td>
                          <td className="py-2 text-right font-medium">
                            -{formatINR(selectedStay.advance_paid)}
                          </td>
                          <td />
                        </tr>
                      )}

                      {loadingFolio ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-[var(--text-muted)]">
                            Loading folio lines...
                          </td>
                        </tr>
                      ) : (
                        folioItems.map((item) => {
                          const lineGst = item.is_payment
                            ? 0
                            : Number(((item.amount * item.gst_rate) / 100).toFixed(2));
                          return (
                            <tr
                              key={item.id}
                              className={
                                item.is_payment ? "text-emerald-600 dark:text-emerald-400" : ""
                              }
                            >
                              <td className="py-2">
                                <span className="uppercase text-[10px] px-1.5 py-0.5 mr-1.5 border border-[var(--border-subtle)] rounded-[2px]">
                                  {item.category.replace("_", " ")}
                                </span>
                                {item.description}
                              </td>
                              <td className="py-2 text-right">{item.quantity}</td>
                              <td className="py-2 text-right">
                                {item.is_payment ? "-" : ""}
                                {formatINR(item.unit_price)}
                              </td>
                              <td className="py-2 text-right">
                                {item.is_payment ? "—" : `${item.gst_rate}%`}
                              </td>
                              <td className="py-2 text-right font-medium">
                                {item.is_payment ? "-" : ""}
                                {formatINR(item.amount + lineGst)}
                              </td>
                              <td className="py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteFolioItem(item.id)}
                                  className="text-rose-500 hover:text-rose-600 cursor-pointer p-1"
                                  title="Remove line"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Folio Totals */}
                <div className="border-t border-[var(--border-subtle)] pt-3 flex flex-col items-end space-y-1 text-xs">
                  <div className="flex justify-between w-64">
                    <span className="text-[var(--text-muted)]">Room + Incidentals Gross:</span>
                    <span className="font-medium">{formatINR(selectedStay.gross_total)}</span>
                  </div>
                  <div className="flex justify-between w-64">
                    <span className="text-[var(--text-muted)]">Total Paid / Advances:</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      -{formatINR(selectedStay.total_paid)}
                    </span>
                  </div>
                  <div className="flex justify-between w-64 text-sm font-semibold pt-1 border-t border-[var(--border-subtle)]">
                    <span>Net Balance Due:</span>
                    <span className={selectedStay.balance_due > 0 ? "text-[#F2C14E]" : ""}>
                      {formatINR(selectedStay.balance_due)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ROOMS & TARIFF */}
      {tab === "rooms" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateRoom}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              Add Room / Cottage / Villa
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Room Number *</label>
                <input
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="101 / Villa-A"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Floor / Wing</label>
                <input
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  placeholder="1st Floor"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Room Type</label>
                <select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  <option value="Standard">Standard</option>
                  <option value="Deluxe">Deluxe</option>
                  <option value="Suite">Suite</option>
                  <option value="Villa">Villa / Cottage</option>
                  <option value="Dormitory">Dormitory</option>
                </select>
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Max Guests</label>
                <input
                  type="number"
                  min={1}
                  value={maxGuests}
                  onChange={(e) => setMaxGuests(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Tariff (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={nightlyRate}
                  onChange={(e) => setNightlyRate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Extra Bed (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={extraBedRate}
                  onChange={(e) => setExtraBedRate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">GST %</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[var(--text-muted)] mb-1">Amenities</label>
              <input
                value={amenities}
                onChange={(e) => setAmenities(e.target.value)}
                placeholder="AC, Wi-Fi, Balcony, Breakfast"
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>

            <button
              type="submit"
              disabled={savingRoom}
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
            >
              Add Room
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 h-fit">
            {rooms.map((rm) => (
              <div
                key={rm.id}
                className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-main)]">
                      Room {rm.room_number}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {rm.room_type} • {rm.floor} • Max {rm.max_guests} guests
                    </div>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${statusPill(
                      rm.status
                    )}`}
                  >
                    {rm.status}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span>
                    <strong className="text-[var(--text-main)]">{formatINR(rm.nightly_rate)}</strong>
                    <span className="text-[var(--text-muted)]"> / night (+{rm.gst_rate}% GST)</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditRoomTarget(rm);
                        setEditRoomType(rm.room_type);
                        setEditRoomRate(String(rm.nightly_rate));
                        setEditRoomExtraBed(String(rm.extra_bed_rate));
                        setEditRoomGst(String(rm.gst_rate));
                      }}
                      className="text-[var(--text-muted)] hover:text-[#6B5B7B] p-1 cursor-pointer"
                      title="Edit room tariff"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {rm.status !== "occupied" && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRoom(rm.id)}
                        className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                        title="Delete room"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {rm.active_guest_name && (
                  <div className="text-[11px] text-[#6B5B7B] bg-[#6B5B7B]/10 px-2 py-1 rounded-[2px]">
                    In-house: {rm.active_guest_name} ({rm.active_booking_number})
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: HOUSEKEEPING */}
      {tab === "housekeeping" && (
        <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F2C14E]" />
              Housekeeping &amp; Room Readiness
            </h2>
            <div className="flex gap-1">
              {(["all", "dirty", "available", "occupied", "maintenance"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHkFilter(f)}
                  className={`px-2.5 py-1 text-xs rounded-[2px] capitalize cursor-pointer border ${
                    hkFilter === f
                      ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {filteredRooms.map((rm) => (
              <div
                key={rm.id}
                className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold">Room {rm.room_number}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {rm.room_type} • {rm.floor}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${statusPill(
                      rm.status
                    )}`}
                  >
                    {rm.status}
                  </span>
                </div>

                {rm.status !== "occupied" && (
                  <div className="flex gap-2">
                    {rm.status !== "available" && (
                      <button
                        type="button"
                        onClick={() => void handleRoomStatus(rm.id, "available")}
                        className="flex-1 py-1.5 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Clean
                      </button>
                    )}
                    {rm.status !== "maintenance" && (
                      <button
                        type="button"
                        onClick={() => void handleRoomStatus(rm.id, "maintenance")}
                        className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500 flex items-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Maint.
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CHECK-OUT SETTLEMENT MODAL */}
      {checkoutTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCheckout}
            className="w-full max-w-md border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4 shadow-xl"
          >
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Check Out — Room {checkoutTarget.room_number}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {checkoutTarget.guest_name} ({checkoutTarget.booking_number})
              </p>
            </div>

            <div className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Gross Folio Total:</span>
                <span>{formatINR(checkoutTarget.gross_total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Paid So Far:</span>
                <span>{formatINR(checkoutTarget.total_paid)}</span>
              </div>
              <div className="flex justify-between font-semibold text-sm pt-1 border-t border-[var(--border-subtle)]">
                <span>Balance Due:</span>
                <span className="text-[#F2C14E]">{formatINR(checkoutTarget.balance_due)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">
                  {Number(checkoutAmount) < 0 ? "Refund Amount (₹)" : "Collect Now (₹)"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={checkoutAmount}
                  onChange={(e) => setCheckoutAmount(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Payment Mode</label>
                <select
                  value={checkoutMode}
                  onChange={(e) => setCheckoutMode(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={checkoutCreateInvoice}
                onChange={(e) => setCheckoutCreateInvoice(e.target.checked)}
                className="rounded-[2px]"
              />
              Generate GST Tax Invoice in Accounting
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
              >
                Confirm Check-Out
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TRANSFER ROOM MODAL */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmTransfer}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4 shadow-xl text-xs"
          >
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Transfer Room — {transferTarget.guest_name}
              </h3>
              <p className="text-[var(--text-muted)] mt-0.5">
                Current: Room {transferTarget.room_number} ({transferTarget.booking_number})
              </p>
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Move to Available Room</label>
              <select
                required
                value={transferRoomId}
                onChange={(e) => setTransferRoomId(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="">Select available room...</option>
                {rooms
                  .filter((r) => r.status === "available" && r.id !== transferTarget.room_id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      Room {r.room_number} ({r.room_type}) — {formatINR(r.nightly_rate)}/night
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!transferRoomId}
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer disabled:opacity-50"
              >
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXTEND / EDIT STAY MODAL */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmEditStay}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4 shadow-xl text-xs"
          >
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Extend / Edit Stay — {editTarget.booking_number}
              </h3>
              <p className="text-[var(--text-muted)] mt-0.5">
                {editTarget.guest_name} • Room {editTarget.room_number}
              </p>
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Check-Out Date</label>
              <input
                type="date"
                required
                min={editTarget.check_in_date}
                value={editCheckOutDate}
                onChange={(e) => setEditCheckOutDate(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Extra Beds</label>
                <input
                  type="number"
                  min={0}
                  value={editExtraBeds}
                  onChange={(e) => setEditExtraBeds(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Nightly Tariff (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editNightlyRate}
                  onChange={(e) => setEditNightlyRate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#6B5B7B] text-white font-medium cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 5: GUEST REGISTER (POLICE / C-FORM LOG) */}
      {tab === "register" && (
        <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
                <BookUser className="w-4 h-4 text-[#6B5B7B]" />
                Guest &amp; Police Register
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Statutory guest arrival/departure log with verified ID proof details
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Register
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] text-left">
                  <th className="py-2 pr-3">Booking #</th>
                  <th className="py-2 pr-3">Guest Name</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">ID Proof</th>
                  <th className="py-2 pr-3">Room</th>
                  <th className="py-2 pr-3">Check-In</th>
                  <th className="py-2 pr-3">Check-Out</th>
                  <th className="py-2 pr-3">Pax</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stays.map((st) => (
                  <tr key={st.id}>
                    <td className="py-2 pr-3 font-mono text-[#6B5B7B]">{st.booking_number}</td>
                    <td className="py-2 pr-3 font-medium text-[var(--text-main)]">
                      {st.guest_name}
                      {st.company_name ? ` (${st.company_name})` : ""}
                    </td>
                    <td className="py-2 pr-3">{st.guest_phone || "—"}</td>
                    <td className="py-2 pr-3">
                      {st.id_proof_number
                        ? `${st.id_proof_type || "ID"}: ${st.id_proof_number}`
                        : "—"}
                    </td>
                    <td className="py-2 pr-3">
                      {st.room_number} ({st.room_type})
                    </td>
                    <td className="py-2 pr-3">{st.check_in_date}</td>
                    <td className="py-2 pr-3">{st.check_out_date}</td>
                    <td className="py-2 pr-3">
                      {st.adults}A{st.children > 0 ? `+${st.children}C` : ""}
                    </td>
                    <td className="py-2 uppercase text-[10px] font-medium">
                      {st.status.replace("_", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EDIT ROOM TARIFF MODAL */}
      {editRoomTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmEditRoom}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4 shadow-xl text-xs"
          >
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Edit Room {editRoomTarget.room_number}
              </h3>
              <p className="text-[var(--text-muted)] mt-0.5">{editRoomTarget.floor}</p>
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Room Type</label>
              <select
                value={editRoomType}
                onChange={(e) => setEditRoomType(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="Standard">Standard</option>
                <option value="Deluxe">Deluxe</option>
                <option value="Suite">Suite</option>
                <option value="Villa">Villa / Cottage</option>
                <option value="Dormitory">Dormitory</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Tariff (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editRoomRate}
                  onChange={(e) => setEditRoomRate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Extra Bed (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editRoomExtraBed}
                  onChange={(e) => setEditRoomExtraBed(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">GST %</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={editRoomGst}
                  onChange={(e) => setEditRoomGst(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditRoomTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save Tariff
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
