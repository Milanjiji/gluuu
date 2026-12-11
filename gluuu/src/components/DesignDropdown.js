/**
 * DesignDropdown.js
 * -----------------
 * Gluuu custom dropdown / select menu (React Native CLI).
 *
 * - AVOIDS native OS picker popups (which carry wide OS rounded curves)
 * - Custom dropdown container with rounded-[2px], crisp 1px border
 * - Tight p-1 padding, sharp rounded-[2px] items
 * - Hover state via active background (#6B5B7B/10)
 * - Active checkmark
 */

import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
} from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from "../design";

export const DesignDropdown = ({
  label,
  value,
  items, // [{ label: string, value: string }]
  onValueChange,
  theme = "light",
  style,
}) => {
  const isDark = theme === "dark";
  const [isOpen, setIsOpen] = useState(false);
  const selectedItem = items.find((i) => i.value === value);

  const borderColor = isOpen
    ? COLORS.dustyPurple
    : isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight;

  return (
    <View style={[styles.wrapper, style]}>
      <TouchableOpacity
        onPress={() => setIsOpen(!isOpen)}
        style={[
          styles.trigger,
          {
            borderColor,
            backgroundColor: isDark ? COLORS.bgSurfaceDark : COLORS.bgSurfaceLight,
          },
        ]}
      >
        <Text style={[styles.triggerText, { color: isDark ? COLORS.textMainDark : COLORS.textMainLight }]}>
          {selectedItem ? selectedItem.label : label}
        </Text>
      </TouchableOpacity>

      {isOpen && (
        <View style={[styles.menu, { borderColor: isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight }]}>
          <FlatList
            data={items}
            renderItem={({ item }) => {
              const isSelected = item.value === value;
              return (
                <TouchableOpacity
                  onPress={() => {
                    onValueChange(item.value);
                    setIsOpen(false);
                  }}
                  style={[
                    styles.item,
                    isSelected && {
                      backgroundColor: `${COLORS.dustyPurple}1A`,
                      borderLeftWidth: 3,
                      borderLeftColor: COLORS.dustyPurple,
                    },
                  ]}
                >
                  <Text style={[
                    styles.itemText,
                    isSelected && { color: COLORS.dustyPurple, fontWeight: "700" },
                  ]}>
                    {item.label}
                    {isSelected && "  ✓"}
                  </Text>
                </TouchableOpacity>
              );
            }}
            keyExtractor={(item) => item.value}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.menuContent}
            ListEmptyComponent={null}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.md,
  },
  trigger: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    minHeight: 44,
  },
  triggerText: {
    fontSize: TYPOGRAPHY.md,
    flex: 1,
  },
  menu: {
    borderWidth: 1,
    borderRadius: RADIUS,
    marginTop: SPACING.xs,
    backgroundColor: "#FFFFFF",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  menuContent: {
    padding: SPACING.xs,
  },
  item: {
    flexDirection: "row",
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS,
    borderLeftWidth: 0,
  },
  itemText: {
    fontSize: TYPOGRAPHY.sm,
    flex: 1,
  },
});

DesignDropdown.displayName = "DesignDropdown";