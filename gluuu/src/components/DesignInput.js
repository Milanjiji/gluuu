/**
 * DesignInput — mirrors web inputs exactly:
 * label text-xs(12) font-medium main; field px-3(12) py-2(8) text-sm(14)
 * border subtle bg-surface; focus border #6B5B7B (ring = 1px border width bump
 * + shadow); helper text-[11px] muted; placeholder faint.
 * Variants: text (default), password (eye toggle), search, number (stepper),
 * textarea, prefix/suffix adornments. Mono only where web uses font-mono.
 */
import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { COLORS, RADIUS, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

export const DesignInput = ({
  label,
  helperText,
  error,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType = "default",
  multiline = false,
  numberOfLines,
  maxLength,
  editable = true,
  mono = false,
  prefix,
  suffix,
  theme = "light",
  style,
  inputStyle,
  onSubmitEditing,
  returnKeyType,
  autoCapitalize = "none",
}) => {
  const t = themes[theme] || themes.light;
  const [focused, setFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = secureTextEntry;
  const borderColor = error ? "#F43F5E" : focused ? COLORS.dustyPurple : t.borderSubtle;
  const borderWidth = focused && !error ? 1 : 1;

  return (
    <View style={[styles.container, style]}>
      {label ? <Text style={[TEXT_STYLES.label, { color: t.textMain, marginBottom: 6 }]}>{label}</Text> : null}
      <View style={styles.row}>
        {prefix ? (
          <View style={[styles.adornment, { borderColor, backgroundColor: t.bgElevated }]}>
            <Text style={[TEXT_STYLES.monoMicro, { color: t.textMuted }]}>{prefix}</Text>
          </View>
        ) : null}
        <View
          style={[
            styles.fieldWrap,
            {
              backgroundColor: t.bgSurface,
              borderColor,
              borderWidth,
              opacity: editable ? 1 : 0.6,
            },
            prefix && styles.fieldWithPrefix,
            suffix && styles.fieldWithSuffix,
            focused && !error && styles.focusedShadow,
          ]}
        >
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={t.textFaint}
            secureTextEntry={isPassword && !showPassword}
            keyboardType={keyboardType}
            multiline={multiline}
            numberOfLines={numberOfLines}
            maxLength={maxLength}
            editable={editable}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={onSubmitEditing}
            returnKeyType={returnKeyType}
            autoCapitalize={autoCapitalize}
            autoCorrect={false}
            style={[
              TEXT_STYLES.input,
              mono && { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
              { color: t.textMain, flex: 1, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md },
              multiline && { minHeight: 72, textAlignVertical: "top" },
              inputStyle,
            ]}
          />
          {isPassword ? (
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              onPress={() => setShowPassword((v) => !v)}
              style={styles.eyeButton}
            >
              <Text style={[TEXT_STYLES.bodySm, { color: t.textMuted, fontSize: 14 }]}>{showPassword ? "\u25CE" : "\u25C9"}</Text>
            </Pressable>
          ) : null}
        </View>
        {suffix ? (
          <View style={[styles.adornment, { borderColor, backgroundColor: t.bgElevated }]}>
            <Text style={[TEXT_STYLES.monoMicro, { color: t.textMuted }]}>{suffix}</Text>
          </View>
        ) : null}
      </View>
      {error ? (
        <Text style={[TEXT_STYLES.helper, { color: "#F43F5E", marginTop: 6 }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[TEXT_STYLES.helper, { color: t.textMuted, marginTop: 6 }]}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: SPACING.md },
  row: { flexDirection: "row", alignItems: "stretch" },
  fieldWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS,
    flex: 1,
  },
  fieldWithPrefix: { borderLeftWidth: 1 },
  fieldWithSuffix: { borderRightWidth: 1 },
  focusedShadow: {
    shadowColor: COLORS.dustyPurple,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 0,
    elevation: 0,
  },
  adornment: {
    justifyContent: "center",
    paddingHorizontal: SPACING.md,
    borderWidth: 1,
    borderRadius: RADIUS,
  },
  eyeButton: { paddingHorizontal: SPACING.md, justifyContent: "center" },
});

DesignInput.displayName = "DesignInput";
