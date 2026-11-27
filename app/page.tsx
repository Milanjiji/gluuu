"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  Moon,
  Sun,
  Bell,
  Check,
  Copy,
  Trash2,
  Edit3,
  ExternalLink,
  ChevronDown,
  AlertTriangle,
  Info,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Filter,
  Plus,
  Minus,
  Sparkles,
  Layers,
  Sliders,
  X,
  TrendingUp,
  TrendingDown,
  Shield,
  Activity,
  Terminal,
  Zap,
} from "lucide-react";

export default function DesignSystemShowcasePage() {
  // Theme state: dark / light
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "inputs" | "buttons" | "toggles" | "data" | "feedback" | "motion">("all");

  // Form states
  const [textVal, setTextVal] = useState("john.doe@enterprise.io");
  const [password, setPassword] = useState("Secur3P@ssw0rd");
  const [showPassword, setShowPassword] = useState(false);
  const [numberCount, setNumberCount] = useState(12);
  const [textareaVal, setTextareaVal] = useState("Antigravity design system with strict 2px border radius and custom Dusty Purple, Charcoal, and Gold color palette.");
  const [searchVal, setSearchVal] = useState("");
  const [selectedRole, setSelectedRole] = useState("developer");
  const [tags, setTags] = useState(["Next.js 16", "TailwindCSS", "TypeScript", "UX Motion"]);
  const [newTagInput, setNewTagInput] = useState("");

  // Dropdown states & refs for tight 2px aesthetic
  const [isSearchSuggestionsOpen, setIsSearchSuggestionsOpen] = useState(false);
  const [isCompoundDropdownOpen, setIsCompoundDropdownOpen] = useState(false);
  const [isCustomSelectOpen, setIsCustomSelectOpen] = useState(false);
  const [selectedProtocol, setSelectedProtocol] = useState("https://");
  const [compoundUrl, setCompoundUrl] = useState("api.gluuu.io/v1");

  const searchRef = useRef<HTMLDivElement>(null);
  const compoundRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLDivElement>(null);

  const rolesList = [
    { id: "developer", label: "Lead Software Engineer", dept: "Engineering" },
    { id: "designer", label: "Senior Product Designer", dept: "Design Systems" },
    { id: "product", label: "Head of Product", dept: "Strategy" },
    { id: "devops", label: "Site Reliability Engineer", dept: "Infrastructure" },
    { id: "security", label: "Security & Compliance Lead", dept: "SecOps" },
  ];

  // Toggle & Selection states
  const [toggleGold, setToggleGold] = useState(true);
  const [togglePurple, setTogglePurple] = useState(true);
  const [check1, setCheck1] = useState(true);
  const [check2, setCheck2] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<"standard" | "pro" | "enterprise">("pro");
  const [sliderVal, setSliderVal] = useState(65);
  const [segmentedView, setSegmentedView] = useState<"grid" | "list" | "table">("grid");

  // Modal & Toast states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Accordion state
  const [openAccordion, setOpenAccordion] = useState<number | null>(0);

  // Task list states
  const [tasks, setTasks] = useState([
    { id: 1, title: "Configure strict 2px border radius across all tokens", tag: "Design System", priority: "High", done: true },
    { id: 2, title: "Apply Dusty Purple (#6B5B7B) brand surfaces & focus rings", tag: "Theming", priority: "High", done: true },
    { id: 3, title: "Add Gold (#F2C14E) accent on interactive triggers", tag: "Components", priority: "Medium", done: false },
    { id: 4, title: "Audit UX Motion: 20 principles with 120ms snappy response", tag: "Animation", priority: "Low", done: false },
  ]);

  // Table selection
  const [selectedRows, setSelectedRows] = useState<number[]>([1, 3]);

  // Motion test states
  const [shakeTrigger, setShakeTrigger] = useState(false);
  const [squashState, setSquashState] = useState(false);
  const [staggerKey, setStaggerKey] = useState(0);

  // Toggle dark class on root document
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDark]);

  // Click outside listener to dismiss tight dropdown menus
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchSuggestionsOpen(false);
      }
      if (compoundRef.current && !compoundRef.current.contains(event.target as Node)) {
        setIsCompoundDropdownOpen(false);
      }
      if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
        setIsCustomSelectOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const copyToClipboard = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    triggerToast(`Copied ${hex} to clipboard!`);
  };

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && newTagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(newTagInput.trim())) {
        setTags([...tags, newTagInput.trim()]);
      }
      setNewTagInput("");
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const toggleTask = (id: number) => {
    setTasks(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const toggleRow = (id: number) => {
    setSelectedRows((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  };

  const tableData = [
    { id: 1, name: "Auth Microservice", type: "Backend API", version: "v2.4.1", status: "Active", progress: 92, updated: "2m ago" },
    { id: 2, name: "Billing Engine & Stripe Webhook", type: "Payments", version: "v1.9.0", status: "Pending", progress: 64, updated: "15m ago" },
    { id: 3, name: "Notification Dispatcher", type: "Queue Worker", version: "v3.1.2", status: "Active", progress: 100, updated: "1h ago" },
    { id: 4, name: "Analytics Ingestion Pipeline", type: "Data Stream", version: "v0.8.4", status: "Paused", progress: 38, updated: "3h ago" },
    { id: 5, name: "Search & Vector Indexer", type: "AI Infrastructure", version: "v2.0.0", status: "Active", progress: 85, updated: "Yesterday" },
  ];

  const filteredTable = tableData.filter(
    (row) => row.name.toLowerCase().includes(searchVal.toLowerCase()) || row.type.toLowerCase().includes(searchVal.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200">
      {/* =========================================================
          TOP NAVIGATION BAR (Strict 2px radius throughout)
         ========================================================= */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo & Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#6B5B7B] rounded-[2px] flex items-center justify-center text-white font-bold text-sm shadow-sm ring-1 ring-[#28282E]/10">
              G
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight text-sm text-[var(--text-main)]">GLUUU UI</span>
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-[#F2C14E] text-[#28282E] rounded-[2px]">
                  2PX RADIUS
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] hidden sm:block">
                Master Design System & Component Library
              </p>
            </div>
          </div>

          {/* Quick Filter Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            {[
              { id: "all", label: "Show All" },
              { id: "inputs", label: "Inputs & Forms" },
              { id: "buttons", label: "Buttons" },
              { id: "toggles", label: "Selection & Toggles" },
              { id: "data", label: "Lists & Tables" },
              { id: "feedback", label: "Feedback & Overlays" },
              { id: "motion", label: "UX Motion" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as "all" | "inputs" | "buttons" | "toggles" | "data" | "feedback" | "motion")}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-all duration-150 ${
                  activeTab === tab.id
                    ? "bg-[#6B5B7B] text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Action Tools: WhatsApp Manager link, Search, Theme Toggle, Profile */}
          <div className="flex items-center gap-2">
            <Link
              href="/whatsapp"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white shadow-xs inline-flex items-center gap-1.5 transition-colors"
            >
              <span>WhatsApp Manager</span>
              <ExternalLink className="w-3 h-3 text-[#F2C14E]" />
            </Link>

            {/* Theme Toggle Button */}
            <button
              onClick={() => setIsDark(!isDark)}
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors"
              title={isDark ? "Switch to Light Mode" : "Switch to Charcoal Dark Mode"}
            >
              {isDark ? <Sun className="w-4 h-4 text-[#F2C14E]" /> : <Moon className="w-4 h-4 text-[#6B5B7B]" />}
            </button>

            {/* Notifications Button with Gold Indicator */}
            <button
              onClick={() => triggerToast("You have 3 unread design notifications")}
              className="relative p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#F2C14E] rounded-full ring-2 ring-[var(--bg-surface)]"></span>
            </button>

            {/* User Profile Pill */}
            <div className="flex items-center gap-2 pl-2 border-l border-[var(--border-subtle)]">
              <div className="w-7 h-7 rounded-[2px] bg-[#28282E] text-[#F2C14E] flex items-center justify-center font-bold text-xs ring-1 ring-[var(--border-subtle)]">
                JD
              </div>
              <span className="text-xs font-medium hidden lg:inline-block">John Doe</span>
            </div>
          </div>
        </div>
      </header>

      {/* =========================================================
          HERO BANNER: COLOR SCHEME & SPECIFICATION OVERVIEW
         ========================================================= */}
      <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] text-xs font-medium">
                <Sparkles className="w-3.5 h-3.5 text-[#6B5B7B]" />
                Attached Palette & Minimalist 2px Architecture
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-main)]">
                Reusable Component & Pattern Showcase
              </h1>
              <p className="text-sm text-[var(--text-muted)] max-w-2xl leading-relaxed">
                Everything your application needs out of the box: zero design bloat, strict 2px border radius,
                tactile feedback, and high-contrast accessibility using the exact <strong>Dusty Purple</strong>, <strong>Charcoal</strong>, and <strong>Gold</strong> theme.
              </p>
            </div>

            {/* Signature Color Swatch Cards */}
            <div className="grid grid-cols-3 gap-2.5 sm:w-auto w-full">
              {/* Dusty Purple */}
              <div
                onClick={() => copyToClipboard("#6B5B7B")}
                className="group cursor-pointer p-3 rounded-[2px] bg-[#6B5B7B] text-white flex flex-col justify-between h-24 w-full sm:w-32 shadow-xs transition-transform duration-100 hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex justify-between items-start">
                  <span className="text-[10px] uppercase font-mono tracking-wider opacity-80">Brand</span>
                  <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity" />
                </div>
                <div>
                  <div className="font-semibold text-xs leading-none">Dusty Purple</div>
                  <div className="text-[11px] font-mono opacity-80 mt-1">#6B5B7B</div>
                </div>
              </div>

              {/* Charcoal */}
              <div
                onClick={() => copyToClipboard("#28282E")}
                className="group cursor-pointer p-3 rounded-[2px] bg-[#28282E] text-white flex flex-col justify-between h-24 w-full sm:w-32 shadow-xs transition-transform duration-100 hover:scale-[1.02] active:scale-[0.98] ring-1 ring-white/10"
              >
                <div className="flex justify-between items-start">
                  <span className="text-[10px] uppercase font-mono tracking-wider opacity-80">Dark</span>
                  <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity" />
                </div>
                <div>
                  <div className="font-semibold text-xs leading-none">Charcoal</div>
                  <div className="text-[11px] font-mono opacity-80 mt-1">#28282E</div>
                </div>
              </div>

              {/* Gold */}
              <div
                onClick={() => copyToClipboard("#F2C14E")}
                className="group cursor-pointer p-3 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex flex-col justify-between h-24 w-full sm:w-32 shadow-xs transition-transform duration-100 hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex justify-between items-start">
                  <span className="text-[10px] uppercase font-mono tracking-wider font-semibold opacity-90">Accent</span>
                  <Copy className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 transition-opacity" />
                </div>
                <div>
                  <div className="font-bold text-xs leading-none text-[#28282E]">Gold</div>
                  <div className="text-[11px] font-mono font-semibold opacity-90 mt-1">#F2C14E</div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Design Specs Strip */}
          <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-[var(--text-muted)] block">Border Radius:</span>
              <strong className="text-[var(--text-main)] font-mono">2px (`rounded-[2px]`)</strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Borders:</span>
              <strong className="text-[var(--text-main)] font-mono">1px Solid Subtle</strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">UX Motion Standard:</span>
              <strong className="text-[var(--text-main)] font-mono">120ms / 200ms ease-out</strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Rules File:</span>
              <strong className="text-[#6B5B7B] font-mono">AGENTS.md & /design</strong>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          MAIN CONTENT AREA
         ========================================================= */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* STATS / KPI CARDS */}
        {(activeTab === "all" || activeTab === "data") && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#6B5B7B]" />
                1. Metrics & Surface Stat Cards
              </h2>
              <span className="text-xs text-[var(--text-muted)] font-mono">2px card elevation</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Stat 1 */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Monthly Active Revenue</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded-[2px]">
                    <TrendingUp className="w-3 h-3" /> +18.4%
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-main)]">$128,450</div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Target: $140,000</span>
                  <span className="font-mono text-[#6B5B7B]">91% met</span>
                </div>
                <div className="mt-2 w-full bg-[var(--border-subtle)] h-1 rounded-[2px] overflow-hidden">
                  <div className="bg-[#6B5B7B] h-1 w-[91%] rounded-[2px]"></div>
                </div>
              </div>

              {/* Stat 2 (Highlight with Gold) */}
              <div className="p-4 rounded-[2px] border-2 border-[#F2C14E] bg-[var(--bg-surface)] shadow-xs relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-[#F2C14E] text-[#28282E] text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-bl-[2px]">
                  Featured
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">API Success Rate</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#28282E] bg-[#F2C14E] px-1.5 py-0.5 rounded-[2px]">
                    <Zap className="w-3 h-3" /> 99.98%
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-main)]">4.82M reqs</div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Downtime: 0s</span>
                  <span className="font-mono text-[#F2C14E] font-semibold">Healthy</span>
                </div>
                <div className="mt-2 w-full bg-[var(--border-subtle)] h-1 rounded-[2px] overflow-hidden">
                  <div className="bg-[#F2C14E] h-1 w-[99%] rounded-[2px]"></div>
                </div>
              </div>

              {/* Stat 3 */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Active Workspaces</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B5B7B] bg-[#6B5B7B]/10 px-1.5 py-0.5 rounded-[2px]">
                    <TrendingUp className="w-3 h-3" /> +12
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-main)]">1,842</div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>All enterprise orgs</span>
                  <span className="font-mono">84% pro</span>
                </div>
                <div className="mt-2 w-full bg-[var(--border-subtle)] h-1 rounded-[2px] overflow-hidden">
                  <div className="bg-[#28282E] dark:bg-white h-1 w-[84%] rounded-[2px]"></div>
                </div>
              </div>

              {/* Stat 4 */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-muted)]">Avg Response Latency</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded-[2px]">
                    <TrendingDown className="w-3 h-3" /> -14ms
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-main)]">42ms</div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Doherty threshold: &lt;400ms</span>
                  <span className="font-mono text-emerald-600">Optimal</span>
                </div>
                <div className="mt-2 w-full bg-[var(--border-subtle)] h-1 rounded-[2px] overflow-hidden">
                  <div className="bg-emerald-500 h-1 w-[100%] rounded-[2px]"></div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 2: TEXT INPUTS & FORM CONTROLS
           ========================================================= */}
        {(activeTab === "all" || activeTab === "inputs") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-[#6B5B7B]" />
                  2. Text Inputs & Form Elements
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Every state and configuration for text inputs with crisp 2px corners, focus rings, and validation feedback.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* 1. Default Standard Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Standard Text Input <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={textVal}
                  onChange={(e) => setTextVal(e.target.value)}
                  placeholder="e.g. user@example.com"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
                />
                <p className="text-[11px] text-[var(--text-muted)]">Standard system input with clear label and helper text.</p>
              </div>

              {/* 2. Leading Icon Input with Tight 2px Suggestions Dropdown */}
              <div className="space-y-1.5" ref={searchRef}>
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Input with Leading Icon (Search + Suggestions)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                    <Search className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={searchVal}
                    onFocus={() => setIsSearchSuggestionsOpen(true)}
                    onChange={(e) => {
                      setSearchVal(e.target.value);
                      setIsSearchSuggestionsOpen(true);
                    }}
                    placeholder="Search components or tokens..."
                    className="w-full pl-9 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
                  />
                  {searchVal ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchVal("");
                        setIsSearchSuggestionsOpen(false);
                      }}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsSearchSuggestionsOpen(!isSearchSuggestionsOpen)}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[var(--text-muted)] hover:text-[#6B5B7B]"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isSearchSuggestionsOpen ? "rotate-180 text-[#6B5B7B]" : ""
                        }`}
                      />
                    </button>
                  )}

                  {/* Tight 2px Suggestions Dropdown Menu */}
                  {isSearchSuggestionsOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-30 animate-pop-in space-y-0.5">
                      <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center justify-between border-b border-[var(--border-subtle)] mb-0.5 pb-1">
                        <span>Matching Results</span>
                        <span className="text-[9px] bg-[var(--bg-elevated)] px-1 rounded-[2px]">Esc / Click away</span>
                      </div>
                      {[
                        { title: "Dusty Purple (#6B5B7B) Brand Token", category: "Color Token", icon: Sparkles },
                        { title: "2px Sharp Border Radius Rule", category: "Standard", icon: Layers },
                        { title: "Gold (#F2C14E) High-Impact CTA", category: "Component", icon: Zap },
                        { title: "UX Motion: 20 Interaction Principles", category: "Guidelines", icon: Activity },
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          onClick={() => {
                            setSearchVal(item.title);
                            setIsSearchSuggestionsOpen(false);
                            triggerToast(`Selected: ${item.title}`);
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-[2px] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)] cursor-pointer flex items-center justify-between transition-colors duration-100 group"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <item.icon className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
                            <span className="font-medium truncate">{item.title}</span>
                          </div>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-elevated)] px-1.5 py-0.5 rounded-[2px] shrink-0 ml-2">
                            {item.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">Includes icon slot and tight 2px suggestions dropdown.</p>
              </div>

              {/* 3. Input with Dropdown (Compound Selector) */}
              <div className="space-y-1.5" ref={compoundRef}>
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Input with Dropdown (Compound Selector)
                </label>
                <div className="relative flex rounded-[2px] shadow-xs">
                  {/* Dropdown Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setIsCompoundDropdownOpen(!isCompoundDropdownOpen)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 border border-r-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[var(--text-main)] text-xs font-mono font-medium rounded-l-[2px] transition-colors focus:outline-none focus:ring-1 focus:ring-[#6B5B7B] cursor-pointer shrink-0"
                  >
                    <span>{selectedProtocol}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-150 ${
                        isCompoundDropdownOpen ? "rotate-180 text-[#6B5B7B]" : ""
                      }`}
                    />
                  </button>

                  {/* Input field */}
                  <input
                    type="text"
                    value={compoundUrl}
                    onChange={(e) => setCompoundUrl(e.target.value)}
                    placeholder="api.domain.io/endpoint"
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] rounded-r-[2px] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
                  />

                  {/* Tight 2px Compound Dropdown Menu */}
                  {isCompoundDropdownOpen && (
                    <div className="absolute left-0 top-full mt-1 w-48 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-30 animate-pop-in space-y-0.5">
                      <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] mb-0.5 pb-1">
                        Select Protocol
                      </div>
                      {[
                        { label: "https://", desc: "Encrypted Web" },
                        { label: "http://", desc: "Local Service" },
                        { label: "wss://", desc: "Live Socket" },
                        { label: "grpc://", desc: "RPC Stream" },
                      ].map((proto) => {
                        const isSelected = selectedProtocol === proto.label;
                        return (
                          <div
                            key={proto.label}
                            onClick={() => {
                              setSelectedProtocol(proto.label);
                              setIsCompoundDropdownOpen(false);
                              triggerToast(`Switched protocol to ${proto.label}`);
                            }}
                            className={`px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between transition-colors duration-100 ${
                              isSelected
                                ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                : "hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)]"
                            }`}
                          >
                            <div className="flex flex-col">
                              <span className="font-mono">{proto.label}</span>
                              <span className="text-[10px] text-[var(--text-muted)]">{proto.desc}</span>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-[#6B5B7B]" />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Dropdown trigger seamlessly anchored to text input with tight 2px borders.
                </p>
              </div>

              {/* 4. Password Input with Interactive Visibility Toggle */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Password Input (with Toggle)</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter security key..."
                    className="w-full px-3 pr-10 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">Click eye icon to reveal or conceal password.</p>
              </div>

              {/* 5. Custom Select Dropdown (Tight 2px instead of OS wide-radius) */}
              <div className="space-y-1.5" ref={selectRef}>
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Custom Select Dropdown (Tight 2px)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsCustomSelectOpen(!isCustomSelectOpen)}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors cursor-pointer text-left"
                  >
                    <span className="font-medium truncate">
                      {rolesList.find((r) => r.id === selectedRole)?.label || "Select an option..."}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 ${
                        isCustomSelectOpen ? "rotate-180 text-[#6B5B7B]" : ""
                      }`}
                    />
                  </button>

                  {/* Tight 2px Dropdown Menu */}
                  {isCustomSelectOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-30 animate-pop-in space-y-0.5">
                      <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] mb-0.5 pb-1 flex items-center justify-between">
                        <span>Select Role</span>
                        <span className="text-[9px] text-[var(--text-muted)]">Tight 2px</span>
                      </div>
                      {rolesList.map((role) => {
                        const isSelected = selectedRole === role.id;
                        return (
                          <div
                            key={role.id}
                            onClick={() => {
                              setSelectedRole(role.id);
                              setIsCustomSelectOpen(false);
                              triggerToast(`Role set to ${role.label}`);
                            }}
                            className={`px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between transition-colors duration-100 ${
                              isSelected
                                ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                : "hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)]"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-[1px] ${
                                  isSelected ? "bg-[#6B5B7B]" : "bg-[var(--text-muted)]"
                                }`}
                              />
                              <span className="truncate">{role.label}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 ml-2">
                              <span className="text-[10px] font-mono text-[var(--text-muted)]">{role.dept}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#6B5B7B]" />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Custom 2px menu replacing default OS wide-radius popups.
                </p>
              </div>

              {/* 6. Prefix & Suffix Adornments */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Prefix & Suffix Adornments</label>
                <div className="flex rounded-[2px] shadow-xs">
                  <span className="inline-flex items-center px-3 border border-r-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] text-xs font-mono rounded-l-[2px]">
                    https://
                  </span>
                  <input
                    type="text"
                    defaultValue="app.gluuu"
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
                  />
                  <span className="inline-flex items-center px-3 border border-l-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] text-xs font-mono rounded-r-[2px]">
                    .internal
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">Modular compound input elements.</p>
              </div>

              {/* 7. Number Stepper Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Number Input with Stepper</label>
                <div className="flex items-center">
                  <button
                    onClick={() => setNumberCount(Math.max(1, numberCount - 1))}
                    className="px-3 py-2 border border-r-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)] rounded-l-[2px] transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    value={numberCount}
                    onChange={(e) => setNumberCount(Number(e.target.value))}
                    className="w-full text-center py-2 text-sm font-mono border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                  <button
                    onClick={() => setNumberCount(numberCount + 1)}
                    className="px-3 py-2 border border-l-0 border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)] rounded-r-[2px] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">Numeric quantity control with button steppers.</p>
              </div>

              {/* 8. Success / Validated State */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Validated Success State</label>
                <div className="relative">
                  <input
                    type="text"
                    defaultValue="workspace-gluuu-alpha"
                    className="w-full px-3 pr-10 py-2 text-sm rounded-[2px] border border-emerald-500 bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-emerald-500">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-[11px] text-emerald-600 font-medium">Identifier is available and valid.</p>
              </div>

              {/* 9. Error Validation State (with shake animation) */}
              <div className={`space-y-1.5 ${shakeTrigger ? "animate-shake" : ""}`}>
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-medium text-rose-500">Error State</label>
                  <button
                    type="button"
                    onClick={() => {
                      setShakeTrigger(true);
                      setTimeout(() => setShakeTrigger(false), 300);
                    }}
                    className="text-[10px] text-[#6B5B7B] underline hover:no-underline"
                  >
                    Test Shake (UX Motion #9)
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    defaultValue="invalid-email-format@@@"
                    className="w-full px-3 pr-10 py-2 text-sm rounded-[2px] border border-rose-500 bg-rose-500/5 text-[var(--text-main)] focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-rose-500">
                    <XCircle className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-[11px] text-rose-500 font-medium">Please enter a valid format without duplicate symbols.</p>
              </div>

              {/* 10. Disabled State */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-muted)]">Disabled Input State</label>
                <input
                  type="text"
                  disabled
                  value="Readonly System Parameter (Locked)"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] opacity-60 text-[var(--text-muted)] cursor-not-allowed"
                />
                <p className="text-[11px] text-[var(--text-muted)]">Unavailable for modification by current permissions.</p>
              </div>
            </div>

            {/* Compound Row: Tags Input & Textarea with live character counter */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {/* Dynamic Tag / Chip Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Multi-Tag / Chip Input (Type & press Enter)
                </label>
                <div className="p-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] flex flex-wrap gap-1.5 items-center min-h-[42px] focus-within:border-[#6B5B7B] focus-within:ring-1 focus-within:ring-[#6B5B7B]">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-[#6B5B7B]/10 text-[#6B5B7B] border border-[#6B5B7B]/20 rounded-[2px] font-medium"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="hover:text-rose-600 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder="Add tag..."
                    className="flex-1 min-w-[100px] text-xs bg-transparent focus:outline-none text-[var(--text-main)] placeholder-[var(--text-faint)] py-1"
                  />
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Removable badge chips with 2px borders for categories or filters.
                </p>
              </div>

              {/* Textarea with Counter */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-medium text-[var(--text-main)]">Multi-line Textarea</label>
                  <span className={`text-[11px] font-mono ${textareaVal.length > 200 ? "text-amber-500" : "text-[var(--text-muted)]"}`}>
                    {textareaVal.length} / 500 characters
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={textareaVal}
                  onChange={(e) => setTextareaVal(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors resize-y"
                />
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 3: BUTTONS & INTERACTIVE ACTIONS
           ========================================================= */}
        {(activeTab === "all" || activeTab === "buttons") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#6B5B7B]" />
                  3. Buttons, Action Triggers & Sizes
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Full hierarchy of buttons adhering to Von Restorff prominence and 120ms snappy interaction.
                </p>
              </div>
            </div>

            {/* Primary & Secondary Color Variants */}
            <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-6">
              <div>
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  Color Hierarchy & Roles
                </h3>
                <div className="flex flex-wrap gap-3 items-center">
                  {/* Gold Primary (Von Restorff Hero CTA) */}
                  <button
                    onClick={() => triggerToast("Primary Gold action clicked!")}
                    className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs transition-all duration-100 hover:scale-[1.01] active:scale-[0.98] inline-flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" /> Primary CTA (Gold)
                  </button>

                  {/* Dusty Purple Brand Action */}
                  <button
                    onClick={() => triggerToast("Brand Purple action triggered!")}
                    className="px-4 py-2 text-sm font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white shadow-xs transition-all duration-100 hover:scale-[1.01] active:scale-[0.98] inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Brand Action (#6B5B7B)
                  </button>

                  {/* Charcoal Secondary */}
                  <button
                    onClick={() => triggerToast("Charcoal button pressed")}
                    className="px-4 py-2 text-sm font-medium rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white shadow-xs transition-all duration-100 hover:scale-[1.01] active:scale-[0.98] inline-flex items-center gap-2"
                  >
                    Secondary (Charcoal)
                  </button>

                  {/* 1px Subtle Outline */}
                  <button
                    onClick={() => triggerToast("Outline button clicked")}
                    className="px-4 py-2 text-sm font-medium rounded-[2px] border border-[var(--border-subtle)] bg-transparent hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-all duration-100 active:scale-[0.98]"
                  >
                    Outline (1px)
                  </button>

                  {/* Subtle / Ghost Button */}
                  <button
                    onClick={() => triggerToast("Ghost action clicked")}
                    className="px-4 py-2 text-sm font-medium rounded-[2px] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 transition-colors duration-100"
                  >
                    Ghost / Text Button
                  </button>

                  {/* Destructive / Danger Button */}
                  <button
                    onClick={() => triggerToast("Destructive warning prompt")}
                    className="px-4 py-2 text-sm font-medium rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-all duration-100 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" /> Delete Resource
                  </button>
                </div>
              </div>

              {/* Sizing Hierarchy: Small, Medium, Large */}
              <div className="pt-4 border-t border-[var(--border-subtle)]">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  Button Sizes (Small, Default, Large)
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  <button className="px-2.5 py-1 text-xs font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] transition-colors">
                    Small Button (px-2.5 py-1)
                  </button>
                  <button className="px-4 py-2 text-sm font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] transition-colors">
                    Default Button (px-4 py-2)
                  </button>
                  <button className="px-5 py-2.5 text-base font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] transition-colors">
                    Large Button (px-5 py-2.5)
                  </button>
                </div>
              </div>

              {/* Interactive States & Icon Toolbars */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
                {/* Disabled State */}
                <div className="flex items-center gap-3">
                  <button
                    disabled
                    className="px-4 py-2 text-sm font-medium rounded-[2px] bg-[var(--border-subtle)] text-[var(--text-faint)] cursor-not-allowed opacity-60"
                  >
                    Disabled State
                  </button>

                  {/* Loading State */}
                  <button
                    disabled
                    className="px-4 py-2 text-sm font-medium rounded-[2px] bg-[#6B5B7B]/70 text-white inline-flex items-center gap-2 cursor-wait"
                  >
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Processing...
                  </button>
                </div>

                {/* Icon Button Group */}
                <div className="inline-flex rounded-[2px] border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-elevated)]">
                  <button
                    onClick={() => triggerToast("Copy trigger")}
                    className="p-1.5 rounded-[2px] hover:bg-[var(--bg-surface)] hover:text-[#6B5B7B] text-[var(--text-muted)] transition-colors"
                    title="Copy"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => triggerToast("Edit trigger")}
                    className="p-1.5 rounded-[2px] hover:bg-[var(--bg-surface)] hover:text-[#6B5B7B] text-[var(--text-muted)] transition-colors"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => triggerToast("Filter trigger")}
                    className="p-1.5 rounded-[2px] hover:bg-[var(--bg-surface)] hover:text-[#6B5B7B] text-[var(--text-muted)] transition-colors"
                    title="Filter"
                  >
                    <Filter className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => triggerToast("Delete trigger")}
                    className="p-1.5 rounded-[2px] hover:bg-[var(--bg-surface)] hover:text-rose-600 text-[var(--text-muted)] transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 4: SELECTION CONTROLS, TOGGLES & SWITCHES
           ========================================================= */}
        {(activeTab === "all" || activeTab === "toggles") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#6B5B7B]" />
                  4. Selection Controls, Toggles & Radios
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Custom sharp 2px toggles, checkboxes with instant feedback, and segmented views.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Card 1: 2px Sharp Toggle Switches */}
              <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Rectangular 2px Toggles
                </h3>

                {/* Gold Active Toggle */}
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">Gold Accent Toggle</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Active state uses #F2C14E</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToggleGold(!toggleGold)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                      toggleGold ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                        toggleGold ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Dusty Purple Toggle */}
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">Dusty Purple Toggle</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Brand state uses #6B5B7B</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTogglePurple(!togglePurple)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                      togglePurple ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                        togglePurple ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Disabled Toggle */}
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] opacity-50">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">Disabled Option</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Locked toggle</div>
                  </div>
                  <div className="relative inline-flex h-6 w-11 rounded-[2px] bg-[var(--border-subtle)] cursor-not-allowed">
                    <span className="inline-block h-5 w-5 rounded-[2px] bg-white dark:bg-[#28282E] shadow-xs translate-x-0.5 mt-[1px]" />
                  </div>
                </div>
              </div>

              {/* Card 2: Custom 2px Checkboxes */}
              <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Custom 2px Checkboxes
                </h3>

                <label className="flex items-start gap-3 cursor-pointer">
                  <div
                    onClick={() => setCheck1(!check1)}
                    className={`w-4 h-4 mt-0.5 rounded-[2px] border flex items-center justify-center transition-colors duration-100 ${
                      check1 ? "bg-[#6B5B7B] border-[#6B5B7B] text-white" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    {check1 && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">Dusty Purple Checked</div>
                    <div className="text-[11px] text-[var(--text-muted)]">High-precision 2px check box</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-[var(--border-subtle)]">
                  <div
                    onClick={() => setCheck2(!check2)}
                    className={`w-4 h-4 mt-0.5 rounded-[2px] border flex items-center justify-center transition-colors duration-100 ${
                      check2 ? "bg-[#F2C14E] border-[#F2C14E] text-[#28282E]" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    {check2 && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">Gold Checked Option</div>
                    <div className="text-[11px] text-[var(--text-muted)]">High-visibility selection</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 opacity-60 cursor-not-allowed pt-2 border-t border-[var(--border-subtle)]">
                  <div className="w-4 h-4 mt-0.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)]">
                    <Minus className="w-2.5 h-2.5" />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--text-muted)]">Indeterminate / Disabled</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Partial selection flag</div>
                  </div>
                </label>
              </div>

              {/* Card 3: Interactive Segmented View & Range Slider */}
              <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Segmented Control & Range
                </h3>

                {/* Segmented Switcher */}
                <div>
                  <div className="text-xs font-medium text-[var(--text-main)] mb-1.5">View Mode:</div>
                  <div className="grid grid-cols-3 p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-center font-medium">
                    {(["grid", "list", "table"] as const).map((view) => (
                      <button
                        key={view}
                        onClick={() => setSegmentedView(view)}
                        className={`py-1 rounded-[2px] capitalize transition-all duration-120 ${
                          segmentedView === view
                            ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                            : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                        }`}
                      >
                        {view}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Range Slider */}
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-medium text-[var(--text-main)]">Memory Allocation</span>
                    <span className="font-mono text-[#6B5B7B] font-bold">{sliderVal}% (8.2 GB)</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sliderVal}
                    onChange={(e) => setSliderVal(Number(e.target.value))}
                    className="w-full accent-[#6B5B7B] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)] font-mono">
                    <span>0 GB</span>
                    <span>16 GB MAX</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Radio Selection Cards (Hick's Law & Von Restorff Recommended Plan) */}
            <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Radio Selection Cards (with Von Restorff Highlight)
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Standard */}
                <div
                  onClick={() => setSelectedPlan("standard")}
                  className={`p-4 rounded-[2px] border cursor-pointer transition-all duration-100 ${
                    selectedPlan === "standard"
                      ? "border-[#6B5B7B] bg-[#6B5B7B]/5 ring-1 ring-[#6B5B7B]"
                      : "border-[var(--border-subtle)] hover:border-[var(--text-muted)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-main)]">Starter Cloud</span>
                    <div
                      className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center ${
                        selectedPlan === "standard" ? "border-[#6B5B7B] bg-[#6B5B7B]" : "border-[var(--border-subtle)]"
                      }`}
                    >
                      {selectedPlan === "standard" && <div className="w-1.5 h-1.5 bg-white rounded-[1px]" />}
                    </div>
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono">$19<span className="text-xs text-[var(--text-muted)]">/mo</span></div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">Core computing, single node database, community support.</p>
                </div>

                {/* Pro (Recommended - Gold Border & Badge) */}
                <div
                  onClick={() => setSelectedPlan("pro")}
                  className={`p-4 rounded-[2px] border-2 cursor-pointer relative transition-all duration-100 ${
                    selectedPlan === "pro"
                      ? "border-[#F2C14E] bg-[#F2C14E]/5 shadow-sm"
                      : "border-[var(--border-subtle)] hover:border-[#F2C14E]"
                  }`}
                >
                  <span className="absolute -top-2.5 right-3 bg-[#F2C14E] text-[#28282E] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[2px] shadow-xs">
                    Recommended
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-main)]">Professional</span>
                    <div
                      className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center ${
                        selectedPlan === "pro" ? "border-[#F2C14E] bg-[#F2C14E]" : "border-[var(--border-subtle)]"
                      }`}
                    >
                      {selectedPlan === "pro" && <div className="w-1.5 h-1.5 bg-[#28282E] rounded-[1px]" />}
                    </div>
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono text-[#F2C14E]">$79<span className="text-xs text-[var(--text-muted)]">/mo</span></div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">Dedicated clusters, automated vector search, 99.99% SLA.</p>
                </div>

                {/* Enterprise */}
                <div
                  onClick={() => setSelectedPlan("enterprise")}
                  className={`p-4 rounded-[2px] border cursor-pointer transition-all duration-100 ${
                    selectedPlan === "enterprise"
                      ? "border-[#6B5B7B] bg-[#6B5B7B]/5 ring-1 ring-[#6B5B7B]"
                      : "border-[var(--border-subtle)] hover:border-[var(--text-muted)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-main)]">Enterprise Scale</span>
                    <div
                      className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center ${
                        selectedPlan === "enterprise" ? "border-[#6B5B7B] bg-[#6B5B7B]" : "border-[var(--border-subtle)]"
                      }`}
                    >
                      {selectedPlan === "enterprise" && <div className="w-1.5 h-1.5 bg-white rounded-[1px]" />}
                    </div>
                  </div>
                  <div className="mt-2 text-xl font-bold font-mono">$299<span className="text-xs text-[var(--text-muted)]">/mo</span></div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">Multi-region failover, custom compliance, 24/7 dedicated engineer.</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 5: LISTS, TABLES & DATA DISPLAY
           ========================================================= */}
        {(activeTab === "all" || activeTab === "data") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#6B5B7B]" />
                  5. Interactive Lists & Data Tables
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Complex enterprise data tables and checklists with batch selection, search filtering, and progress gauges.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Interactive Checklist (Stagger Principle #3) */}
              <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Interactive Checklist
                  </h3>
                  <span className="text-[11px] font-mono text-[#6B5B7B]">
                    {tasks.filter((t) => t.done).length} of {tasks.length} done
                  </span>
                </div>

                <div className="space-y-2">
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => toggleTask(task.id)}
                      className={`p-3 rounded-[2px] border transition-all duration-150 cursor-pointer flex items-start gap-3 ${
                        task.done
                          ? "bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)] text-[var(--text-muted)]"
                          : "bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[#6B5B7B]"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 mt-0.5 rounded-[2px] border flex items-center justify-center ${
                          task.done ? "bg-[#6B5B7B] border-[#6B5B7B] text-white" : "border-[var(--border-subtle)]"
                        }`}
                      >
                        {task.done && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-xs font-medium ${task.done ? "line-through opacity-70" : "text-[var(--text-main)]"}`}>
                          {task.title}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#6B5B7B]/10 text-[#6B5B7B] font-mono">
                            {task.tag}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-medium ${
                              task.priority === "High"
                                ? "bg-rose-500/10 text-rose-600"
                                : task.priority === "Medium"
                                ? "bg-[#F2C14E]/20 text-[#28282E] dark:text-[#F2C14E]"
                                : "bg-[var(--border-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Full Width Data Table (2 cols on desktop) */}
              <div className="lg:col-span-2 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Services & Node Health Data Grid
                  </h3>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Filter records..."
                      value={searchVal}
                      onChange={(e) => setSearchVal(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono">
                        <th className="py-2.5 px-3 w-8">
                          <input
                            type="checkbox"
                            checked={selectedRows.length === tableData.length}
                            onChange={(e) =>
                              setSelectedRows(e.target.checked ? tableData.map((t) => t.id) : [])
                            }
                            className="rounded-[2px] accent-[#6B5B7B]"
                          />
                        </th>
                        <th className="py-2.5 px-3">Service Name</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Load %</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredTable.map((row) => {
                        const isSelected = selectedRows.includes(row.id);
                        return (
                          <tr
                            key={row.id}
                            className={`hover:bg-[var(--bg-elevated)]/50 transition-colors ${
                              isSelected ? "bg-[#6B5B7B]/5" : ""
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleRow(row.id)}
                                className="rounded-[2px] accent-[#6B5B7B]"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[var(--text-main)]">
                              {row.name}
                              <span className="block text-[10px] font-mono text-[var(--text-muted)]">
                                {row.version} • {row.updated}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">{row.type}</td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-medium ${
                                  row.status === "Active"
                                    ? "bg-emerald-500/10 text-emerald-600"
                                    : row.status === "Pending"
                                    ? "bg-[#F2C14E]/20 text-[#28282E] dark:text-[#F2C14E]"
                                    : "bg-rose-500/10 text-rose-600"
                                }`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                {row.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] w-7">{row.progress}%</span>
                                <div className="w-16 bg-[var(--border-subtle)] h-1.5 rounded-[2px] overflow-hidden">
                                  <div
                                    className={`h-full rounded-[2px] ${
                                      row.progress === 100
                                        ? "bg-emerald-500"
                                        : row.progress > 70
                                        ? "bg-[#6B5B7B]"
                                        : "bg-[#F2C14E]"
                                    }`}
                                    style={{ width: `${row.progress}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() => triggerToast(`Restarting ${row.name}`)}
                                  className="p-1 hover:text-[#6B5B7B] rounded-[2px]"
                                  title="Restart"
                                >
                                  <Zap className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => triggerToast(`Editing ${row.name}`)}
                                  className="p-1 hover:text-[#6B5B7B] rounded-[2px]"
                                  title="Edit"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Table Footer with Pagination */}
                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <div>
                    {selectedRows.length} of {tableData.length} row(s) selected
                  </div>
                  <div className="flex items-center gap-1 font-mono">
                    <button className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40">
                      Prev
                    </button>
                    <span className="px-2 py-1 bg-[#6B5B7B] text-white rounded-[2px]">1</span>
                    <button className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]">
                      2
                    </button>
                    <button className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]">
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 6: FEEDBACK BANNERS, ACCORDIONS & MODALS
           ========================================================= */}
        {(activeTab === "all" || activeTab === "feedback") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#6B5B7B]" />
                  6. Alerts, Overlays & Modals
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Notification banners, modal dialogs with fast exit (Principle #18), and interactive accordions.
                </p>
              </div>
            </div>

            {/* Alert Banners */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Brand Alert (Dusty Purple) */}
              <div className="p-4 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 flex items-start gap-3">
                <Info className="w-4 h-4 text-[#6B5B7B] mt-0.5 shrink-0" />
                <div className="text-xs">
                  <strong className="font-semibold text-[#6B5B7B] block">Design System Synchronized</strong>
                  <p className="text-[var(--text-main)] mt-0.5">
                    All components are linked to AGENTS.md and ready for high-velocity full-stack development.
                  </p>
                </div>
              </div>

              {/* Warning Alert (Gold) */}
              <div className="p-4 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#28282E] dark:text-[#F2C14E] mt-0.5 shrink-0" />
                <div className="text-xs">
                  <strong className="font-semibold text-[#28282E] dark:text-[#F2C14E] block">
                    Strict Border Radius Enforcement
                  </strong>
                  <p className="text-[var(--text-main)] mt-0.5">
                    Remember to never introduce rounded-full or rounded-lg into buttons or surfaces.
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Triggers for Modal and Toast */}
            <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)]">Overlays & Dialog Demos</h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Test the accessible modal dialog and bottom toast notification.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white shadow-xs transition-colors"
                >
                  Open Modal Dialog
                </button>
                <button
                  onClick={() => triggerToast("New build artifact generated successfully (120ms)")}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs transition-colors"
                >
                  Trigger Toast Notification
                </button>
              </div>
            </div>

            {/* Accordion / Collapsible */}
            <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
              {[
                {
                  title: "How does the strict 2px radius rule benefit web app development?",
                  content:
                    "A crisp 2px border radius provides an architectural, dense, and high-precision feel favored by developer tools, trading terminals, and modern SaaS dashboards. It eliminates design ambiguity so you never spend hours tweaking border-radius sliders.",
                },
                {
                  title: "Where are the design rules loaded before answering any prompt?",
                  content:
                    "All color hex values, 2px radius guidelines, and the 20 UX Motion principles are documented in AGENTS.md, which Antigravity loads unconditionally as directory rules on every question.",
                },
                {
                  title: "How do I invoke the motion guide when building new features?",
                  content:
                    "Use the slash command /design or prompt about UI animation; it will consult the 20 UX motion principles with concrete timing values (e.g. 100-150ms hover, 250ms enter, 120ms exit).",
                },
              ].map((faq, index) => (
                <div key={index} className="transition-colors">
                  <button
                    onClick={() => setOpenAccordion(openAccordion === index ? null : index)}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-left text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <span>{faq.title}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-200 ${
                        openAccordion === index ? "rotate-180 text-[#6B5B7B]" : ""
                      }`}
                    />
                  </button>
                  {openAccordion === index && (
                    <div className="px-5 pb-4 text-xs text-[var(--text-muted)] leading-relaxed animate-slide-down">
                      {faq.content}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* =========================================================
            SECTION 7: UX MOTION PRINCIPLES INTERACTIVE LAB
           ========================================================= */}
        {(activeTab === "all" || activeTab === "motion") && (
          <section className="space-y-6">
            <div className="border-b border-[var(--border-subtle)] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight uppercase text-[var(--text-muted)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F2C14E]" />
                  7. UX Motion Principles: Live Playground
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Interactive implementations of the 20 UX motion rules (squash & stretch, stagger cascade, snappy 120ms feedback).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Principle 1: Squash and Stretch */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                <span className="text-[10px] font-mono uppercase text-[#6B5B7B] font-bold">Rule #1</span>
                <h4 className="text-xs font-semibold text-[var(--text-main)]">Squash and Stretch (120ms)</h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Scale X expands while Scale Y compresses to preserve surface area on click.
                </p>
                <div className="pt-2">
                  <button
                    onMouseDown={() => setSquashState(true)}
                    onMouseUp={() => setSquashState(false)}
                    className={`w-full py-2.5 rounded-[2px] bg-[#6B5B7B] text-white text-xs font-medium transition-all duration-100 ${
                      squashState ? "scale-x-110 scale-y-90" : "scale-100"
                    }`}
                  >
                    Press Me to Squash
                  </button>
                </div>
              </div>

              {/* Principle 3: Stagger Cascade */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                <span className="text-[10px] font-mono uppercase text-[#6B5B7B] font-bold">Rule #3</span>
                <h4 className="text-xs font-semibold text-[var(--text-main)]">Stagger Reveal (40ms)</h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Items enter one after another in under 240ms total cascade.
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => setStaggerKey((prev) => prev + 1)}
                    className="w-full py-2.5 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 text-xs font-medium transition-colors"
                  >
                    Replay Stagger
                  </button>
                  <div key={staggerKey} className="mt-2 space-y-1">
                    {[1, 2, 3].map((item, idx) => (
                      <div
                        key={item}
                        style={{ animationDelay: `${idx * 50}ms` }}
                        className="p-1 rounded-[2px] bg-[var(--bg-elevated)] text-[10px] font-mono text-center animate-slide-down"
                      >
                        Item #{item} (staggered +{idx * 50}ms)
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Principle 9: Exaggerated Feedback */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                <span className="text-[10px] font-mono uppercase text-[#6B5B7B] font-bold">Rule #9</span>
                <h4 className="text-xs font-semibold text-[var(--text-main)]">Exaggerated Shake (280ms)</h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Physical recoil to clearly signal validation failure.
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => {
                      setShakeTrigger(true);
                      setTimeout(() => setShakeTrigger(false), 300);
                    }}
                    className={`w-full py-2.5 rounded-[2px] bg-rose-600 text-white text-xs font-medium ${
                      shakeTrigger ? "animate-shake" : ""
                    }`}
                  >
                    Trigger Wrong Action
                  </button>
                </div>
              </div>

              {/* Principle 18: Fast Closing */}
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
                <span className="text-[10px] font-mono uppercase text-[#6B5B7B] font-bold">Rule #18</span>
                <h4 className="text-xs font-semibold text-[var(--text-main)]">Fast Closing (100ms)</h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Open leisurely in 220ms, close instantly in 100ms to get out of the way.
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="w-full py-2.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-bold transition-all hover:bg-[#DFAC37]"
                  >
                    Open & Rapid-Dismiss
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* =========================================================
          MODAL DIALOG (Origin Awareness & Strict 2px Radius)
         ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div className="w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center text-xs font-bold">
                  !
                </div>
                <h3 className="text-sm font-bold text-[var(--text-main)]">Confirm System Migration</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              This will re-index all schemas under the <strong>Dusty Purple (#6B5B7B)</strong> theme and enforce <strong>2px border radius</strong> across all generated tables and inputs.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--border-subtle)]/30 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  triggerToast("Migration applied with 2px borders!");
                }}
                className="px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs transition-colors"
              >
                Proceed & Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          FLOATING TOAST NOTIFICATION (Principle #16 & #18)
         ========================================================= */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 animate-pop-in">
          <div className="flex items-center gap-3 px-4 py-3 rounded-[2px] bg-[#28282E] text-white shadow-xl border border-white/10 ring-1 ring-black/20 text-xs">
            <CheckCircle2 className="w-4 h-4 text-[#F2C14E] shrink-0" />
            <span className="font-medium">{toastMessage}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="ml-2 text-white/60 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================
          FOOTER WITH QUICK REFERENCE
         ========================================================= */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8 px-4 sm:px-6 lg:px-8 mt-16 text-xs text-[var(--text-muted)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--text-main)]">Gluuu Web App Template</span>
            <span>•</span>
            <span>Border Radius: 2px</span>
            <span>•</span>
            <span className="font-mono text-[#6B5B7B]">Dusty Purple</span>
            <span className="font-mono text-[var(--text-main)]">Charcoal</span>
            <span className="font-mono text-[#F2C14E]">Gold</span>
          </div>
          <div>All rules saved in AGENTS.md & /design for future prompts.</div>
        </div>
      </footer>
    </div>
  );
}
