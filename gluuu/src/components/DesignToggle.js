/**
 * DesignToggle — web: button w-11(44) h-6(24) rounded-[2px] border;
 * thumb w-5(20) h-5(20) rounded-[2px] bg-white shadow; off bg border-subtle,
 * on bg gold or purple; thumb translate off 2px / on 22px. Disabled 50%.
 * Animated 150ms with cubic-bezier(.16,1,.3,1). NOT a pill.
 */
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import { COLORS, MOTION, RADIUS, SHADOW } from "../design";
import { themes } from "../design/theme";

const TRACK_W = 44;
const TRACK_H = 24;
const THUMB = 20;
const OFF_X = 2;
const ON_X = TRACK_W - THUMB - 2; // 22

export const DesignToggle = ({
  value,
  onValueChange,
  variant = "gold",
  disabled = false,
  theme = "light",
  accessibilityLabel,
}) => {
  const t = themes[theme] || themes.light;
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: MOTION.color,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  const bg = value ? (variant === "purple" ? COLORS.dustyPurple : COLORS.gold) : t.borderSubtle;
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [OFF_X, ON_X] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, checked: !!value }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onValueChange && onValueChange(!value)}
      style={[styles.track, { backgroundColor: bg, borderColor: value ? "transparent" : t.borderSubtle, opacity: disabled ? 0.5 : 1 }]}
    >
      <Animated.View
        style={[
          styles.thumb,
          { transform: [{ translateX }] },
          value ? styles.thumbOnShadow : null,
        ]}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: RADIUS,
    borderWidth: 1,
    justifyContent: "center",
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: RADIUS,
    backgroundColor: "#FFFFFF",
    ...SHADOW.sm,
  },
  thumbOnShadow: {},
});

DesignToggle.displayName = "DesignToggle";
