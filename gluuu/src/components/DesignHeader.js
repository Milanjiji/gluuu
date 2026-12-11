/**
 * DesignHeader.js
 * ---------------
 * Gluuu top header (React Native CLI).
 * Mirrors the web header.tsx layout adapted for mobile.
 *
 * - Logo + brand identity (GLUUU + "2PX RADIUS" badge)
 * - Theme toggle button
 * - Notification bell with gold dot
 * - User profile / sign-in area
 * - Strict 2px border radius on all buttons
 */

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from "../design";

export const DesignHeader = ({
  theme = "light",
  onThemeToggle,
  onNotificationPress,
  onProfilePress,
  onSignOut,
  userName,
  isSignedIn = false,
}) => {
  const isDark = theme === "dark";
  const initials = userName
    ? userName.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "U"
    : "U";

  return (
    <View style={[styles.container, { backgroundColor: isDark ? COLORS.bgSurfaceDark : COLORS.bgSurfaceLight }]}>
      <View style={styles.bar}>
        <View style={styles.brandRow}>
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>G</Text>
          </View>
          <View style={styles.brandText}>
            <Text style={styles.brandTitle}>GLUUU</Text>
            <View style={styles.badgeRow}>
              <Text style={styles.badgeText}>2PX RADIUS</Text>
            </View>
          </View>
        </View>

        <View style={styles.spacer} />

        <View style={styles.actions}>
          <TouchableOpacity
            onPress={onThemeToggle}
            style={[styles.actionButton, { borderColor: isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight }]}
          >
            <Text style={styles.actionIcon}>{isDark ? "\u{1F319}" : "\u{1F31A}"}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={onNotificationPress} style={styles.actionButton}>
            <View style={styles.notificationWrapper}>
              <Text style={styles.actionIcon}>&#128277;</Text>
              <View style={styles.notificationDot} />
            </View>
          </TouchableOpacity>

          {isSignedIn ? (
            <View style={styles.profileWrapper}>
              <TouchableOpacity onPress={onProfilePress} style={styles.profileButton}>
                <View style={styles.avatar}>{initials}</View>
                <Text style={styles.profileName}>{userName || "Account"}</Text>
                <Text style={styles.settingsIcon}>&#128100;</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onSignOut} style={styles.signoutButton}>
                <Text style={styles.signoutText}>Log out</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.signinButton}>
              <Text style={styles.signinText}>Sign in</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};
const styles = StyleSheet.create({
  container: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtleLight,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    height: 56,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  logoBox: {
    width: 32,
    height: 32,
    backgroundColor: COLORS.dustyPurple,
    borderRadius: RADIUS,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(40,40,46,0.1)",
  },
  logoText: {
    color: "#FFFFFF",
    fontSize: TYPOGRAPHY.sm,
    fontWeight: "800",
  },
  brandText: {
    gap: 2,
  },
  brandTitle: {
    fontSize: TYPOGRAPHY.md,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  badgeText: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "700",
    fontFamily: "monospace",
    textTransform: "uppercase",
    color: COLORS.charcoal,
    backgroundColor: COLORS.gold,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    borderRadius: RADIUS,
  },
  spacer: {
    width: 40,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderRadius: RADIUS,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.bgSurfaceLight,
  },
  actionIcon: {
    fontSize: TYPOGRAPHY.md,
  },
  notificationWrapper: {
    position: "relative",
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationDot: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.gold,
    borderWidth: 2,
    borderColor: COLORS.bgSurfaceLight,
  },
  profileWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.borderSubtleLight,
    paddingLeft: SPACING.sm,
  },
  profileButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    borderRadius: RADIUS,
    backgroundColor: COLORS.bgSurfaceLight,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: RADIUS,
    backgroundColor: COLORS.charcoal,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
  },
  profileName: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    color: COLORS.textMain,
    maxWidth: 140,
  },
  settingsIcon: {
    fontSize: TYPOGRAPHY.xs,
    color: COLORS.textMuted,
  },
  signoutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    borderRadius: RADIUS,
    backgroundColor: COLORS.bgSurfaceLight,
  },
  signoutText: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    color: COLORS.textMuted,
  },
  signinButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    backgroundColor: COLORS.gold,
    borderRadius: RADIUS,
  },
  signinText: {
    color: COLORS.charcoal,
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
  },
});

DesignHeader.displayName = "DesignHeader";