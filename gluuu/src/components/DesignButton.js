/**
 * DesignButton.js
 * ---------------
 * Gluuw design system button component (React Native CLI).
 *
 * Variants:
 *   - primary   : Gold fill (#F2C14E), Charcoal text — high-emphasis CTA (Von Restorff)
 *   - brand     : Dusty Purple fill (#6B5B7B), white text — brand action
 *   - secondary : Charcoal fill (#28282E), white text — solid secondary
 *   - outline   : Transparent fill, 1px border, subtle hover fill — outline / ghost
 *
 * All buttons use strict 2px border radius. Press feedback scales to 0.98.
 */

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY, MOTION } from "../design";

const VARIANT_STYLES = {
  primary: {
    bg: COLORS.gold,
    text: COLORS.charcoal,
    border: "transparent",
  },
  brand: {
    bg: COLORS.dustyPurple,
    text: "#FFFFFF",
    border: "transparent",
  },
  secondary: {
    bg: COLORS.charcoal,
    text: "#FFFFFF",
    border: "transparent",
  },
  outline: {
    bg: "transparent",
    text: COLORS.textMain,
    border: COLORS.borderSubtle,
  },
};

export const DesignButton = ({
  variant = "primary",
  title,
  onPress,
  disabled = false,
  style,
  textStyle,
}) => {
  const variantStyle = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;

  const isDisabled = disabled || variant === "outline" && false; // outline never auto-disables via variant

  const bgColor = isDisabled
    ? COLORS.charcoalSubtle
    : variantStyle.bg;

  return (
    <TouchableOpacity
      activeOpacity={0.98}
      onPress={onPress}
      disabled={isDisabled}
      style={[
        styles.container,
        {
          backgroundColor: bgColor,
          borderWidth: 1,
          borderColor: variantStyle.border,
        },
        style,
      ]}
    >
      <Text style={[styles.text, { color: variantStyle.text }, textStyle]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44, // Fitts's law: min 44pt touch target
    ...(MOTION && {}), // placeholder; transitions handled via animated press in RN
  },
  text: {
    fontSize: TYPOGRAPHY.md,
    fontWeight: "600",
    textAlign: "center",
  },
});

DesignButton.displayName = "DesignButton";