/**
 * DesignSidebar.js
 * ----------------
 * Gluuu collapsible sidebar (React Native CLI).
 * Mirrors the web app-sidebar.tsx layout adapted for mobile.
 *
 * - Collapsible (expanded / collapsed)
 * - Active state: Dusty Purple (#6B5B7B), white text
 * - Badge support (Gold #F2C14E active, subtle inactive)
 * - Strict 2px border radius on all items
 */

import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY, SHADOW } from "../design";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "Home" },
  { id: "whatsapp", label: "WhatsApp Manager", icon: "MessageSquare", badge: "Soon" },
  { id: "accounting", label: "Accounting", icon: "Calculator", badge: "Soon" },
];

export const DesignSidebar = ({ activeItem, onItemPress, collapsed = false }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <View style={styles.root}>
      <View style={styles.mobileTrigger}>
        <TouchableOpacity
          onPress={() => setMobileOpen(true)}
          style={styles.mobileButton}
        >
          <Text style={styles.mobileButtonText}>&#9776; Sections</Text>
        </TouchableOpacity>
        <Text style={styles.mobileCurrent}>
          {NAV_ITEMS.find((i) => i.id === activeItem)?.label || "Workspace"}
        </Text>
      </View>

      <View style={[styles.sidebar, collapsed ? styles.sidebarCollapsed : styles.sidebarExpanded]}>
        <View style={styles.sidebarHeader}>
          {!collapsed && <Text style={styles.sidebarBrand}>Workspace</Text>}
          <TouchableOpacity style={styles.toggleButton}>
            <Text style={styles.toggleText}>{collapsed ? "&#9654;" : "&#9664;"}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.navContainer}>
          {NAV_ITEMS.map((item) => {
            const active = item.id === activeItem;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => onItemPress && onItemPress(item.id)}
                style={[
                  styles.navItem,
                  active && styles.navItemActive,
                  collapsed && styles.navItemCollapsed,
                ]}
              >
                <View style={styles.navItemContent}>
                  <Text style={[styles.navIcon, { color: active ? COLORS.dustyPurple : COLORS.textMuted }]}>
                    {getIconEmoji(item.icon)}
                  </Text>
                  {!collapsed && <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>}
                </View>
                {!collapsed && item.badge && (
                  <View style={[
                    styles.badge,
                    active ? { backgroundColor: COLORS.gold } : { backgroundColor: COLORS.charcoalSubtle },
                  ]}>
                    <Text style={[styles.badgeText, active ? { color: COLORS.charcoal } : { color: COLORS.textMuted }]}>
                      {item.badge}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {mobileOpen && <View style={styles.overlay} />}
    </View>
  );
};

const getIconEmoji = (iconName) => {
  const map = {
    Home: "\u{1F3E0}",
    MessageSquare: "\u{1F4AC}",
const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  mobileTrigger: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    backgroundColor: COLORS.bgSurfaceLight,
    display: SCREEN_WIDTH > 768 ? "none" : "flex",
  },
  mobileButton: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    backgroundColor: COLORS.bgSurfaceLight,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  mobileButtonText: {
    fontSize: TYPOGRAPHY.xs,
    color: COLORS.dustyPurple,
    marginLeft: SPACING.xs,
  },
  mobileCurrent: {
    fontSize: TYPOGRAPHY.xs,
    fontFamily: "monospace",
    color: COLORS.textMuted,
  },
  sidebar: {
    flex: 1,
    borderRightWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    backgroundColor: COLORS.bgSurfaceLight,
    ...SHADOW.sm,
  },
  sidebarExpanded: {
    width: 224,
  },
  sidebarCollapsed: {
    width: 56,
  },
  sidebarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderColor: COLORS.borderSubtleLight,
  },
  sidebarBrand: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "800",
    fontFamily: "monospace",
    textTransform: "uppercase",
    letterSpacing: 1,
    color: COLORS.textMuted,
  },
  toggleButton: {
    padding: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    borderRadius: RADIUS,
    backgroundColor: COLORS.bgSurfaceLight,
  },
  toggleText: {
    fontSize: TYPOGRAPHY.xs,
    color: COLORS.textMuted,
  },
  navContainer: {
    flex: 1,
    paddingVertical: SPACING.xs,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS,
    marginHorizontal: SPACING.xs,
    marginVertical: 2,
  },
  navItemActive: {
    backgroundColor: COLORS.dustyPurple,
  },
  navItemCollapsed: {
    justifyContent: "center",
    paddingHorizontal: 0,
  },
  navItemContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  navIcon: {
    fontSize: TYPOGRAPHY.md,
    width: 24,
    textAlign: "center",
  },
  navLabel: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    color: COLORS.textMuted,
    marginLeft: SPACING.sm,
  },
  navLabelActive: {
    color: "#FFFFFF",
  },
  badge: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS,
    marginLeft: SPACING.sm,
  },
  badgeText: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    fontFamily: "monospace",
    textTransform: "uppercase",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.4)",
    zIndex: 50,
  },
});

DesignSidebar.displayName = "DesignSidebar";
    Calculator: "\u{1F9EE}",
  };
  return map[iconName] || "\u{2022}";
};