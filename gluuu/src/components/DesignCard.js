/**
 * DesignCard.js
 * -------------
 * Gluuu design system card surface (React Native CLI).
 *
 * - 1px border, strict 2px border radius
 * - Subtle box shadow
 * - Surface background (light/dark theme aware)
 */

import React from "react";
import { View, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING, SHADOW } from "../design";

export const DesignCard = ({ children, theme = "light", style }) => {
  const isDark = theme === "dark";
  return (
    <View
      style={[
        styles.container(isDark),
        { borderColor: isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight },
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = {
  container: (isDark) => ({
    backgroundColor: isDark ? COLORS.bgSurfaceDark : COLORS.bgSurfaceLight,
    borderWidth: 1,
    borderRadius: RADIUS,
    ...SHADOW.sm,
    overflow: "hidden",
  }),
};

DesignCard.displayName = "DesignCard";