/**
 * DesignInput.js
 * --------------
 * Gluuu design system text input (React Native CLI).
 *
 * - 1px border (light: #E3E0E8, dark: #373440), strict 2px border radius
 * - Focus ring: border Dusty Purple (#6B5B7B)
 * - Clear label, helper text support
 */

import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
} from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from "../design";

export const DesignInput = ({
  label,
  helperText,
  value,
  onChangeText,
  secureTextEntry = false,
  disabled = false,
  theme = "light",
  style,
  inputStyle,
}) => {
  const isDark = theme === "dark";
  const [isFocused, setIsFocused] = useState(false);

  const borderColor = disabled
    ? COLORS.charcoalSubtle
    : (isFocused ? COLORS.dustyPurple : isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight);

  const bgColor = disabled
    ? COLORS.charcoalSubtle
    : isDark ? COLORS.bgSurfaceDark : COLORS.bgSurfaceLight;

  return (
    <View style={[styles.wrapper, style]}>
      {label && (
        <Text style={[styles.label, { color: disabled ? COLORS.textMuted : (isDark ? COLORS.textMainDark : COLORS.textMainLight) }]}>
          {label}
        </Text>
      )}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        editable={!disabled}
        style={[
          styles.input,
          {
            borderColor,
            backgroundColor: bgColor,
            color: disabled ? COLORS.textMuted : (isDark ? COLORS.textMainDark : COLORS.textMainLight),
          },
          inputStyle,
        ]}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
      />
      {helperText && (
        <Text style={[styles.helper, { color: isDark ? COLORS.textFaintDark : COLORS.textFaintLight }]}>
          {helperText}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.md,
  },
  label: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    marginBottom: SPACING.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPOGRAPHY.md,
    minHeight: 44,
  },
  helper: {
    fontSize: TYPOGRAPHY.xs,
    marginTop: SPACING.xs,
  },
});

DesignInput.displayName = "DesignInput";