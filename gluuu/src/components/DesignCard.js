/** DesignCard — web: p-5/p-6 rounded-[2px] border subtle bg-surface shadow-xs. */
import React from "react";
import { StyleSheet, View } from "react-native";
import { RADIUS, SHADOW, SPACING } from "../design";
import { themes } from "../design/theme";

export const DesignCard = ({ children, theme = "light", padding = "lg", style }) => {
  const t = themes[theme] || themes.light;
  const pad = padding === "md" ? SPACING.xl : padding === "sm" ? SPACING.lg : SPACING.xxl;
  return (
    <View style={[styles.container, { backgroundColor: t.bgSurface, borderColor: t.borderSubtle, padding: pad }, style]}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS,
    borderWidth: 1,
    ...SHADOW.xs,
  },
});

DesignCard.displayName = "DesignCard";
