/**
 * BottomFloatingBar — RN bottom tab bar (no web equivalent).
 * h-14(56) border-t subtle bg-surface; tab: icon 20 + label 11;
 * active: gold@8% bg, purple semibold label. FAB 44 gold (circular
 * per product spec — sole radius exception) charcoal "+". Safe-area aware.
 */
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

const TABS = [
  { id: "home", label: "Home", glyph: "\u25CE" },
  { id: "search", label: "Search", glyph: "\u2315" },
  { id: "create", label: "Create" },
  { id: "wallet", label: "Wallet", glyph: "\u25A2" },
  { id: "profile", label: "Profile", glyph: "\u25C9" },
];

export const BottomFloatingBar = ({ activeTab = "home", onTabPress, onCreatePress, theme = "light" }) => {
  const t = themes[theme] || themes.light;
  return (
    <View style={[styles.container, { backgroundColor: t.bgSurface, borderTopColor: t.borderSubtle }]}>
      {TABS.map((tab) => {
        if (tab.id === "create") {
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="button"
              accessibilityLabel="Create"
              hitSlop={6}
              onPress={onCreatePress}
              style={({ pressed }) => [styles.fab, { backgroundColor: pressed ? COLORS.goldHover : COLORS.gold, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
            >
              <Text style={styles.fabText}>+</Text>
            </Pressable>
          );
        }
        const isActive = activeTab === tab.id;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            hitSlop={4}
            onPress={() => onTabPress && onTabPress(tab.id)}
            style={({ pressed }) => [
              styles.tab,
              { backgroundColor: isActive ? "rgba(242,193,78,0.08)" : pressed ? "rgba(107,91,123,0.08)" : "transparent" },
            ]}
          >
            <Text style={[styles.tabIcon, { color: isActive ? COLORS.dustyPurple : t.textFaint }]}>{tab.glyph}</Text>
            <Text style={[TEXT_STYLES.helper, { color: isActive ? COLORS.dustyPurple : t.textMuted, fontWeight: isActive ? "600" : "400" }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.xs,
    borderTopWidth: 1,
    paddingBottom: Platform.OS === "ios" ? 4 : 0,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: SPACING.xs,
    borderRadius: 2,
  },
  tabIcon: { fontSize: 19, lineHeight: 22 },
  fab: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: "center", justifyContent: "center",
    marginHorizontal: SPACING.xs,
  },
  fabText: { color: COLORS.charcoal, fontSize: 24, lineHeight: 28, fontWeight: "300" },
});

BottomFloatingBar.displayName = "BottomFloatingBar";
