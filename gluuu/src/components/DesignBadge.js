/**
 * DesignBadge.js
 * --------------
 * Gluuu design system badge / tag component (React Native CLI).
 *
 * - Sharp 2px border radius
 * - Compact padding (px-2 py-0.5 equivalent)
 * - font-medium, text-xs
 */

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from "../design";

export const DesignBadge = ({ children, variant = "default", style }) => {
  const variants = {
    default: { bg: COLORS.charcoalSubtle, text: COLORS.textMain },
    gold: { bg: COLORS.gold, text: COLORS.charcoal },
    dusty: { bg: COLORS.dustyPurple, text: "#FFFFFF" },
    subtle: { bg: COLORS.dustyPurpleSubtle, text: COLORS.dustyPurple },
  };

  const v = variants[variant] || variants.default;

  return (
    <View style={[styles.container, { backgroundColor: v.bg }, style]}>
      <Text style={[styles.text, { color: v.text }]}>{children}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});

DesignBadge.displayName = "DesignBadge";