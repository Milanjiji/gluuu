/**
 * DesignModal — web Section 9: backdrop bg-black/60; card max-w-md(448)
 * p-6(24) rounded-[2px] border subtle bg-surface shadow-2xl animate-pop-in;
 * header: icon 24x24 purple white bold "!" + title text-sm(14) bold +
 * close X muted->main; message text-xs(12) muted leading-relaxed;
 * footer pt-2(8) border-t subtle, buttons right: Cancel px-3.5 py-1.5
 * text-xs outline, Confirm gold px-4 py-1.5 text-xs semibold.
 */
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, MOTION, RADIUS, SHADOW, SPACING, TEXT_STYLES } from "../design";
import { themes } from "../design/theme";
import { DesignButton } from "./DesignButton";

export const DesignModal = ({
  visible,
  onClose,
  title = "Confirm Action",
  message,
  icon = "!",
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  onConfirm,
  destructive = false,
  theme = "light",
}) => {
  const t = themes[theme] || themes.light;
  const anim = useRef(new Animated.Value(0)).current;
  const backdrop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      anim.setValue(0);
      backdrop.setValue(0);
      Animated.parallel([
        Animated.timing(anim, { toValue: 1, duration: MOTION.enter, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 1, duration: MOTION.enter, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      ]).start();
    }
  }, [visible, anim, backdrop]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });
  const cardOpacity = anim;

  return (
    <Modal visible={!!visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Dismiss" onPress={onClose} />
        <Animated.View
          style={[
            styles.card,
            { backgroundColor: t.bgSurface, borderColor: t.borderSubtle, opacity: cardOpacity, transform: [{ scale }] },
          ]}
        >
          <View style={styles.header}>
            <View style={[styles.iconBox, { backgroundColor: destructive ? "#F43F5E" : COLORS.dustyPurple }]}>
              <Text style={styles.iconText}>{icon}</Text>
            </View>
            <Text style={[TEXT_STYLES.modalTitle, { color: t.textMain, flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={[TEXT_STYLES.bodySm, { color: t.textMuted, fontSize: 16 }]}>\u00D7</Text>
            </Pressable>
          </View>
          {message ? <Text style={[TEXT_STYLES.modalBody, { color: t.textMuted, marginTop: SPACING.md }]}>{message}</Text> : null}
          <View style={[styles.footer, { borderTopColor: t.borderSubtle }]}>
            <DesignButton variant="outline" size="sm" title={cancelLabel} onPress={onClose} theme={theme} style={styles.footerBtn} textStyle={TEXT_STYLES.buttonSm} />
            <DesignButton variant="primary" size="sm" title={confirmLabel} onPress={() => { if (onConfirm) onConfirm(); if (onClose) onClose(); }} theme={theme} style={styles.footerBtn} textStyle={TEXT_STYLES.buttonSmSemibold} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  card: {
    width: "100%",
    maxWidth: 448,
    borderRadius: RADIUS,
    borderWidth: 1,
    padding: SPACING.xxl,
    ...SHADOW.lg,
  },
  header: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  iconBox: { width: 24, height: 24, borderRadius: RADIUS, alignItems: "center", justifyContent: "center" },
  iconText: { color: "#FFFFFF", fontSize: 12, lineHeight: 16, fontWeight: "700" },
  closeBtn: { padding: SPACING.xs },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
  },
  footerBtn: { minWidth: 88 },
});

DesignModal.displayName = "DesignModal";
