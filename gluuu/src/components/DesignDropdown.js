/**
 * DesignDropdown — custom 2px menu (NEVER native select).
 * Web: label text-xs medium; trigger px-3 py-2 text-sm border subtle
 * bg-surface, chevron rotates 180deg; menu p-1(4) border subtle
 * bg-surface shadow-lg, items px-2.5 py-1.5 text-xs, hover/selected
 * bg #6B5B7B@10% + 3px left bar, check icon on selected. Helper 11px muted.
 */
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, MOTION, RADIUS, SHADOW, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

export const DesignDropdown = ({
  label,
  helperText,
  options = [],
  value,
  onChange,
  placeholder = "Select...",
  disabled = false,
  theme = "light",
  style,
}) => {
  const t = themes[theme] || themes.light;
  const [open, setOpen] = useState(false);
  const [pressedKey, setPressedKey] = useState(null);
  const chevron = useRef(new Animated.Value(0)).current;
  const menuAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(chevron, {
      toValue: open ? 1 : 0,
      duration: MOTION.color,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
    if (open) {
      menuAnim.setValue(0);
      Animated.timing(menuAnim, {
        toValue: 1,
        duration: MOTION.enter,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
        useNativeDriver: true,
      }).start();
    }
  }, [open, chevron, menuAnim]);

  const selected = options.find((o) => o.value === value);
  const rotate = chevron.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const menuOpacity = menuAnim;
  const menuTranslateY = menuAnim.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] });

  const handleSelect = (opt) => {
    if (onChange) onChange(opt.value);
    setOpen(false);
  };

  return (
    <View style={[styles.container, style]}>
      {label ? <Text style={[TEXT_STYLES.label, { color: t.textMain, marginBottom: 6 }]}>{label}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        hitSlop={4}
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: t.bgSurface,
            borderColor: open ? COLORS.dustyPurple : t.borderSubtle,
            opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            TEXT_STYLES.input,
            { color: selected ? t.textMain : t.textFaint, flex: 1 },
          ]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Animated.Text style={[styles.chevron, { color: t.textMuted, transform: [{ rotate }] }]}>\u25BC</Animated.Text>
      </Pressable>
      {open ? (
        <Animated.View
          style={[
            styles.menu,
            { backgroundColor: t.bgSurface, borderColor: t.borderSubtle, opacity: menuOpacity, transform: [{ translateY: menuTranslateY }] },
          ]}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            const isPressed = pressedKey === opt.value;
            return (
              <Pressable
                key={String(opt.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => handleSelect(opt)}
                onPressIn={() => setPressedKey(opt.value)}
                onPressOut={() => setPressedKey(null)}
                style={[
                  styles.item,
                  (isSelected || isPressed) && { backgroundColor: "rgba(107,91,123,0.10)" },
                ]}
              >
                {isSelected ? <View style={styles.leftBar} /> : <View style={styles.barSpacer} />}
                <Text
                  numberOfLines={1}
                  style={[
                    TEXT_STYLES.buttonSm,
                    { color: isSelected ? COLORS.dustyPurple : t.textMain, flex: 1, fontWeight: isSelected ? "600" : "400" },
                  ]}
                >
                  {opt.label}
                  {opt.description ? <Text style={[TEXT_STYLES.helper, { color: t.textMuted }]}>  \u00B7 {opt.description}</Text> : null}
                </Text>
                {isSelected ? <Text style={[styles.check, { color: COLORS.dustyPurple }]}>\u2713</Text> : null}
              </Pressable>
            );
          })}
        </Animated.View>
      ) : null}
      {helperText ? <Text style={[TEXT_STYLES.helper, { color: t.textMuted, marginTop: 6 }]}>{helperText}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: SPACING.md },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS,
    borderWidth: 1,
    minHeight: 38,
  },
  chevron: { fontSize: 10, marginLeft: SPACING.sm },
  menu: {
    marginTop: 4,
    padding: SPACING.xs,
    borderRadius: RADIUS,
    borderWidth: 1,
    ...SHADOW.lg,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS,
    minHeight: 32,
  },
  leftBar: { width: 3, alignSelf: "stretch", backgroundColor: COLORS.dustyPurple, borderRadius: RADIUS, marginRight: 8 },
  barSpacer: { width: 3, marginRight: 8 },
  check: { fontSize: 12, fontWeight: "700", marginLeft: SPACING.sm },
});

DesignDropdown.displayName = "DesignDropdown";
