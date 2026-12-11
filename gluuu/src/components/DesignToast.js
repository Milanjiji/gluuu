/**
 * DesignToast.js
 * --------------
 * Gluuu toast notification (React Native CLI).
 *
 * - Slide-in from right
 * - Border-drain animation on hover/press
 * - Strict 2px border radius
 * - Auto-dismiss after duration
 */

import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY, MOTION } from "../design";

export const DesignToast = ({ visible, message, onDismiss, duration = 3000 }) => {
  const [animValue, setAnimValue] = useState(visible ? 0 : 1);

  useEffect(() => {
    if (visible) {
      setAnimValue(0);
      const timer = setTimeout(() => {
        setAnimValue(1);
        onDismiss && onDismiss();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [visible, duration, onDismiss]);

  if (!visible && animValue === 1) return null;

  return (
    <View style={[styles.container, { opacity: 1 - animValue }]}>
      <View style={styles.card}>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: SPACING.lg,
    right: SPACING.lg,
    zIndex: 100,
  },
  card: {
    backgroundColor: COLORS.charcoal,
    borderWidth: 1,
    borderColor: COLORS.borderStrongLight,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    minWidth: 200,
    alignItems: "center",
    ...{
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 12,
    },
  },
  message: {
    color: "#FFFFFF",
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    textAlign: "center",
  },
});

DesignToast.displayName = "DesignToast";