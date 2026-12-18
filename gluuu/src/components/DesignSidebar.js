/**
 * DesignSidebar — web app-sidebar parity (compact mobile rail):
 * w-224 expanded / w-56 collapsed, border-r subtle bg-surface;
 * brand text-[11px] mono bold uppercase tracking-wider muted;
 * item px-3 py-2 text-xs, active purple bg white text, hover purple@10%,
 * badge gold (active) / charcoalSubtle. Icons via unicode glyphs (no emoji).
 */
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { COLORS, RADIUS, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

const ICONS = {
  Dashboard: "\u25CE", Calculator: "=\u00F7", BookOpen: "\u25A6", FileText: "\u25A4",
  Receipt: "\u25A3", Users: "\u25C9", Package: "\u25A5", Landmark: "\u2696",
  TrendingUp: "\u2197", TrendingDown: "\u2198", Wallet: "\u25A2", Repeat: "\u21BB",
  Bell: "\uD83D\uDD14", Percent: "%", Settings: "\u2699", Youtube: "\u25B6",
  HelpCircle: "?", MessageSquare: "\u2709",
};

export const DesignSidebar = ({
  activeItem = "Dashboard",
  onNavigate,
  collapsed = false,
  theme = "light",
  items,
}) => {
  const t = themes[theme] || themes.light;
  const navItems = items || [
    { label: "Dashboard", badge: null },
    { label: "Calculator" },
    { label: "BookOpen", display: "Ledger" },
    { label: "FileText", display: "Invoices", badge: "12" },
    { label: "Receipt", display: "Bills" },
    { label: "Users", display: "Contacts" },
    { label: "Package", display: "Items" },
    { label: "Landmark", display: "Banking" },
    { label: "TrendingUp", display: "Reports" },
    { label: "Settings", display: "Settings" },
  ];
  return (
    <View style={[styles.container, collapsed && styles.collapsed, { backgroundColor: t.bgSurface, borderRightColor: t.borderSubtle }]}>
      <View style={[styles.brandRow, { borderBottomColor: t.borderSubtle }]}>
        {!collapsed ? <Text style={[TEXT_STYLES.sidebarBrand, { color: t.textMuted }]}>NAVIGATION</Text> : null}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        {navItems.map((item) => {
          const isActive = item.label === activeItem;
          const labelText = item.display || item.label;
          return (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              hitSlop={4}
              onPress={() => onNavigate && onNavigate(item.label)}
              style={({ pressed }) => [
                styles.item,
                collapsed && styles.itemCollapsed,
                { backgroundColor: isActive ? COLORS.dustyPurple : pressed ? "rgba(107,91,123,0.10)" : "transparent" },
              ]}
            >
              <Text style={[styles.icon, { color: isActive ? "#FFFFFF" : t.textMuted }]}>{ICONS[item.label] || "\u2022"}</Text>
              {!collapsed ? (
                <>
                  <Text numberOfLines={1} style={[TEXT_STYLES.buttonSm, { color: isActive ? "#FFFFFF" : t.textMuted, flex: 1 }]}>{labelText}</Text>
                  {item.badge ? (
                    <View style={[styles.badge, { backgroundColor: isActive ? COLORS.gold : t.charcoalSubtle }]}>
                      <Text style={[TEXT_STYLES.monoMicro, { color: isActive ? COLORS.charcoal : t.textMuted }]}>{item.badge}</Text>
                    </View>
                  ) : null}
                </>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: 224, borderRightWidth: 1 },
  collapsed: { width: 56 },
  brandRow: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, borderBottomWidth: 1 },
  list: { padding: SPACING.sm, gap: 2 },
  item: {
    flexDirection: "row", alignItems: "center", gap: SPACING.md,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
    borderRadius: RADIUS, minHeight: 36,
  },
  itemCollapsed: { justifyContent: "center", paddingHorizontal: 0 },
  icon: { fontSize: 15, lineHeight: 20, width: 20, textAlign: "center" },
  badge: { borderRadius: RADIUS, paddingHorizontal: 6, paddingVertical: 1 },
});

DesignSidebar.displayName = "DesignSidebar";
