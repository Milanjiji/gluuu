/**
 * DesignHeader — mirrors web components/header.tsx exactly:
 * h-16(64) border-b subtle bg-surface; logo 32x32 purple white bold-14 G
 * ring charcoal/10; title text-sm(14) semibold tracking-tight; micro-badge
 * gold px-1.5 py-0.5 text-[10px] mono uppercase; subtitle text-[11px] muted;
 * icon buttons p-2(32) border subtle muted->purple; bell dot gold circle;
 * avatar 28x28 charcoal GOLD bold-12 initials ring subtle (web: text-[#F2C14E]);
 * profile name text-xs(12) medium truncate; sign-in gold px-3 py-1.5 text-xs.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, RADIUS, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";

const initialsOf = (name) =>
  (name || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] && p[0].toUpperCase())
    .join("") || "U";

export const DesignHeader = ({
  title = "GLUUU",
  subtitle = "Web Application Platform",
  userName,
  showUser = true,
  isDark = false,
  onThemeToggle,
  onBellPress,
  onSignIn,
  onProfilePress,
  theme = "light",
}) => {
  const t = themes[theme] || themes.light;
  const initials = initialsOf(userName);
  const iconStyle = ({ pressed }) => [
    styles.iconButton,
    { borderColor: pressed ? COLORS.dustyPurple : t.borderSubtle, backgroundColor: t.bgSurface, opacity: pressed ? 0.9 : 1 },
  ];
  return (
    <View style={[styles.container, { backgroundColor: t.bgSurface, borderBottomColor: t.borderSubtle }]}>
      <View style={styles.left}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>G</Text>
        </View>
        <View>
          <View style={styles.titleRow}>
            <Text style={[TEXT_STYLES.brandTitle, { color: t.textMain }]}>{title}</Text>
            <View style={styles.microBadge}>
              <Text style={[TEXT_STYLES.microBadge, { color: COLORS.charcoal }]}>2PX RADIUS</Text>
            </View>
          </View>
          <Text style={[TEXT_STYLES.brandSub, { color: t.textMuted }]}>{subtitle}</Text>
        </View>
      </View>
      <View style={styles.right}>
        <Pressable accessibilityRole="button" accessibilityLabel={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"} hitSlop={6} onPress={onThemeToggle} style={iconStyle}>
          <Text style={[styles.iconGlyph, { color: isDark ? COLORS.gold : COLORS.dustyPurple }]}>{isDark ? "\u2600" : "\u263D"}</Text>
        </Pressable>
        <View>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={6} onPress={onBellPress} style={iconStyle}>
            <Text style={[styles.iconGlyph, { color: t.textMuted }]}>\uD83D\uDD14</Text>
          </Pressable>
          <View pointerEvents="none" style={[styles.bellDot, { backgroundColor: COLORS.gold, borderColor: t.bgSurface }]} />
        </View>
        {showUser && userName ? (
          <View style={[styles.profileWrap, { borderLeftColor: t.borderSubtle }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Account settings" hitSlop={6} onPress={onProfilePress} style={({ pressed }) => [styles.profile, { opacity: pressed ? 0.7 : 1 }]}>
              <View style={[styles.avatar, { backgroundColor: COLORS.charcoal, borderColor: t.borderSubtle }]}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <Text numberOfLines={1} style={[TEXT_STYLES.buttonSm, { color: t.textMain, maxWidth: 110 }]}>{userName}</Text>
              <Text style={[styles.gear, { color: t.textMuted }]}>\u2699</Text>
            </Pressable>
          </View>
        ) : showUser ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Sign in" hitSlop={6} onPress={onSignIn} style={({ pressed }) => [styles.signIn, { backgroundColor: pressed ? COLORS.goldHover : COLORS.gold }]}>
            <Text style={[TEXT_STYLES.buttonSm, { color: COLORS.charcoal }]}>Sign in</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
  },
  left: { flexDirection: "row", alignItems: "center", gap: SPACING.md, flexShrink: 1 },
  logo: {
    width: 32, height: 32,
    borderRadius: RADIUS,
    backgroundColor: COLORS.dustyPurple,
    alignItems: "center", justifyContent: "center",
  },
  logoText: { color: "#FFFFFF", fontSize: 14, lineHeight: 20, fontWeight: "700" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  microBadge: { backgroundColor: COLORS.gold, borderRadius: RADIUS, paddingHorizontal: 6, paddingVertical: 2 },
  right: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  iconButton: { width: 32, height: 32, borderRadius: RADIUS, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  iconGlyph: { fontSize: 15, lineHeight: 20 },
  bellDot: { position: "absolute", top: 5, right: 5, width: 8, height: 8, borderRadius: 4, borderWidth: 2 },
  profileWrap: { paddingLeft: SPACING.sm, borderLeftWidth: 1, marginLeft: SPACING.xs },
  profile: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  avatar: { width: 28, height: 28, borderRadius: RADIUS, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  avatarText: { color: COLORS.gold, fontSize: 12, lineHeight: 16, fontWeight: "700" },
  gear: { fontSize: 12, lineHeight: 16 },
  signIn: { borderRadius: RADIUS, paddingHorizontal: SPACING.md, paddingVertical: 6 },
});

DesignHeader.displayName = "DesignHeader";
