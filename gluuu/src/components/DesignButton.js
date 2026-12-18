/**
 * DesignButton.js — mirrors web app/page.tsx Section 3 exactly.
 * primary (gold, semibold) / brand (purple) / secondary (charcoal) /
 * outline (1px subtle) / ghost (muted text). Sizes md (px16 py8 text14)
 * and sm (px12 py6 text12). Press: scale 0.98 @100ms cubic-bezier(.16,1,.3,1),
 * pressed bg = web hover color. Touch target expanded to 44px via hitSlop.
 */
import React, { useRef } from "react";
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, MOTION, RADIUS, SHADOW, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

const VARIANTS = (t) => ({
  primary:   { bg: COLORS.gold, pressedBg: COLORS.goldHover, fg: COLORS.charcoal, weight: "600", border: "transparent" },
  brand:     { bg: COLORS.dustyPurple, pressedBg: COLORS.dustyPurpleLight, fg: "#FFFFFF", weight: "500", border: "transparent" },
  secondary: { bg: COLORS.charcoal, pressedBg: COLORS.charcoalLight, fg: "#FFFFFF", weight: "500", border: "transparent" },
  outline:   { bg: "transparent", pressedBg: t.borderSubtle, fg: t.textMain, weight: "500", border: t.borderSubtle },
  ghost:     { bg: "transparent", pressedBg: t.borderSubtle, fg: t.textMuted, weight: "500", border: "transparent" },
});

const SIZES = {
  md: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, text: TEXT_STYLES.button, hitSlop: 4 },
  sm: { paddingHorizontal: SPACING.md, paddingVertical: 6, text: TEXT_STYLES.buttonSm, hitSlop: 8 },
};

export const DesignButton = ({
  variant = "primary",
  size = "md",
  title,
  children,
  icon,
  iconRight,
  onPress,
  disabled = false,
  loading = false,
  theme = "light",
  style,
  textStyle,
}) => {
  const t = themes[theme] || themes.light;
  const v = VARIANTS(t)[variant] || VARIANTS(t).primary;
  const s = SIZES[size] || SIZES.md;
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;
  const label = title ?? children;

  const animateTo = (value) =>
    Animated.timing(scale, {
      toValue: value,
      duration: MOTION.press,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={typeof label === "string" ? label : undefined}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        hitSlop={s.hitSlop}
        android_ripple={Platform.OS === "android" ? { color: "rgba(107,91,123,0.18)", borderless: false, radius: RADIUS } : undefined}
        onPress={onPress}
        onPressIn={() => !isDisabled && animateTo(0.98)}
        onPressOut={() => animateTo(1)}
        style={({ pressed }) => [
          styles.base,
          s.paddingHorizontal !== undefined && { paddingHorizontal: s.paddingHorizontal, paddingVertical: s.paddingVertical },
          { backgroundColor: pressed && !isDisabled ? v.pressedBg : v.bg, borderColor: v.border, opacity: isDisabled ? 0.5 : 1 },
          variant !== "outline" && variant !== "ghost" && SHADOW.xs,
          style,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={v.fg} />
        ) : (
          <View style={styles.row}>
            {icon ? <Text style={[styles.icon, { color: v.fg }]}>{icon}</Text> : null}
            <Text style={[s.text, { fontWeight: v.weight, color: v.fg }, textStyle]}>{label}</Text>
            {iconRight ? <Text style={[styles.icon, { color: v.fg }]}>{iconRight}</Text> : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  icon: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
});

DesignButton.displayName = "DesignButton";
