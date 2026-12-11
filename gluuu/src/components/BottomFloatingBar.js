/**
 * BottomFloatingBar.js
 * --------------------
 * Gluuu bottom floating navigation bar (React Native CLI).
 * Mobile-only component — does not exist in the web design system,
 * added specifically for the RN app per product requirement.
 *
 * - Bottom tab navigation with 3-5 destinations
 * - Optional Floating Action Button (FAB) centered above the bar
 * - Active tab: Gold (#F2C14E) fill / Dusty Purple accent
 * - Inactive tab: muted text
 * - Strict 2px border radius on all buttons
 */

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from "../design";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: "\u{1F3E0}" },
  { id: "whatsapp", label: "WhatsApp", icon: "\u{1F4AC}" },
  { id: "accounting", label: "Accounting", icon: "\u{1F9EE}" },
];

export const BottomFloatingBar = ({ activeTab, onTabPress, showFAB = false, onFABPress }) => {
  const isSmallScreen = SCREEN_WIDTH < 768;

  if (!isSmallScreen) return null;

  return (
    <View style={styles.container}>
      {showFAB && (
        <TouchableOpacity
          onPress={onFABPress}
          style={styles.fab}
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>
      )}

      <View style={styles.bar}>
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => onTabPress && onTabPress(tab.id)}
              style={[
                styles.tab,
                active && styles.tabActive,
              ]}
            >
              <View style={styles.tabContent}>
                <Text style={styles.tabIcon}>{tab.icon}</Text>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "relative",
    flexDirection: "column",
    alignItems: "center",
    paddingBottom: SPACING.xxl,
  },
  fab: {
    position: "absolute",
    top: -14,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.gold,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  fabText: {
    color: COLORS.charcoal,
    fontSize: TYPOGRAPHY.lg,
    fontWeight: "800",
  },
  bar: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    width: "100%",
    maxWidth: 500,
    height: 56,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtleLight,
    backgroundColor: COLORS.bgSurfaceLight,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS,
  },
  tabActive: {
    backgroundColor: `${COLORS.gold}15`,
  },
  tabContent: {
    alignItems: "center",
  },
  tabIcon: {
    fontSize: TYPOGRAPHY.lg,
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.dustyPurple,
  },
});

BottomFloatingBar.displayName = "BottomFloatingBar";