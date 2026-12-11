/**
 * DesignToggle.js
 * ---------------
 * Gluuu design system toggle / switch (React Native CLI).
 *
 * - Rectangular track with rounded-[2px] outer container
 * - 2px radius thumb (no pill shape)
 * - Active background: Gold (#F2C14E) or Dusty Purple (#6B5B7B)
 */

import React, { useState } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING } from "../design";

export const DesignToggle = ({
  value = false,
  onValueChange,
  activeColor = COLORS.gold,
  theme = "light",
  style,
}) => {
  const isDark = theme === "dark";
  const trackBg = value
    ? activeColor
    : isDark ? COLORS.charcoalSubtleDark : COLORS.borderSubtleLight;

  return (
    <TouchableOpacity
      onPress={() => onValueChange && onValueChange(!value)}
      style={[styles.track, { backgroundColor: trackBg }, style]}
    >
      <View style={[
        styles.thumb,
        { backgroundColor: value ? "#FFFFFF" : COLORS.textMuted },
        value ? { left: "auto", right: 2 } : { left: 2, right: "auto" },
      ]} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  track: {
    width: 44,
    height: 22,
    borderRadius: RADIUS,
    justifyContent: "center",
    paddingHorizontal: 2,
    alignItems: "center",
  },
  thumb: {
    width: 18,
    height: 18,
    borderRadius: RADIUS,
  },
});

DesignToggle.displayName = "DesignToggle";