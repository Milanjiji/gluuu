/** DesignBadge — web: px-2 py-0.5 text-xs font-medium rounded-[2px].
 *  Micro variant = header badge: px-1.5 py-0.5 text-[10px] mono uppercase gold. */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS, RADIUS, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

const VARIANTS = (t) => ({
  default: { bg: COLORS.charcoalSubtle, fg: COLORS.charcoal },
  gold: { bg: COLORS.gold, fg: COLORS.charcoal },
  dusty: { bg: COLORS.dustyPurple, fg: "#FFFFFF" },
  subtle: { bg: t.dustyPurpleSubtle, fg: COLORS.dustyPurple },
  outline: { bg: "transparent", fg: t.textMuted },
});

export const DesignBadge = ({ children, variant = "default", micro = false, theme = "light", style }) => {
  const t = themes[theme] || themes.light;
  const v = VARIANTS(t)[variant] || VARIANTS(t).default;
  return (
    <View style={[styles.container, micro ? styles.micro : styles.normal, { backgroundColor: v.bg }, variant === "outline" && { borderWidth: 1, borderColor: t.borderSubtle }, style]}>
      <Text style={[micro ? TEXT_STYLES.microBadge : TEXT_STYLES.badge, { color: v.fg }]}>{children}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { borderRadius: RADIUS, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  normal: { paddingHorizontal: SPACING.sm, paddingVertical: 2 },
  micro: { paddingHorizontal: 6, paddingVertical: 2 },
});

DesignBadge.displayName = "DesignBadge";
