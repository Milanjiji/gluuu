/**
 * DesignToast — web toast-provider parity:
 * charcoal card rounded-[2px], 1.5px gold drain border (variant color),
 * icon 16 (gold success/message, #8E7D9F info, #F43F5E error),
 * title text-xs(12) semibold white, body text-[11px] #C9C5D4,
 * close X muted->white. Enter slide-in 280ms cubic(.16,1,.3,1),
 * exit 220ms. Auto-dismiss 5s (error 8s). Max 3 visible.
 */
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS, RADIUS, SPACING, TEXT_STYLES } from "../design";

const VARIANT_ICON = { success: "\u2713", message: "\u2709", info: "i", error: "!" };
const variantColor = (v) =>
  v === "error" ? COLORS.toastError : v === "info" ? COLORS.toastInfo : COLORS.toastSuccess;

const ToastCard = ({ toast, onDismiss }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1, duration: 280, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => dismiss(), toast.duration || 5000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismiss = () => {
    if (exiting) return;
    setExiting(true);
    Animated.timing(anim, {
      toValue: 0, duration: 220, easing: Easing.in(Easing.ease), useNativeDriver: true,
    }).start(() => onDismiss(toast.id));
  };

  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [80, 0] });
  const opacity = anim;
  const color = variantColor(toast.variant);

  return (
    <Animated.View style={[styles.card, { borderColor: color, opacity, transform: [{ translateX }] }]}>
      <Text style={[styles.icon, { color }]}>{toast.iconText || VARIANT_ICON[toast.variant] || "\u2713"}</Text>
      <View style={styles.body}>
        <Text style={[TEXT_STYLES.toastTitle, { color: "#FFFFFF" }]} numberOfLines={2}>{toast.title}</Text>
        {toast.body ? <Text style={[TEXT_STYLES.toastBody, { color: COLORS.toastBody, marginTop: 2 }]} numberOfLines={3}>{toast.body}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" hitSlop={10} onPress={dismiss} style={({ pressed }) => [styles.close, { opacity: pressed ? 1 : 0.6 }]}>
        <Text style={[styles.closeText, { color: exiting ? "#FFFFFF" : COLORS.toastBody }]}>\u00D7</Text>
      </Pressable>
    </Animated.View>
  );
};

export const DesignToast = ({ toasts = [], onDismiss }) => (
  <View pointerEvents="box-none" style={styles.stack}>
    {toasts.slice(0, 3).map((toast) => (
      <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
    ))}
  </View>
);

export const useToasts = () => {
  const [toasts, setToasts] = useState([]);
  const show = (options) => {
    const id = options.id || "toast_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    const variant = options.variant || "info";
    const duration = options.duration ?? (variant === "error" ? 8000 : 5000);
    setToasts((prev) => [{ id, title: options.title, body: options.body, variant, duration, iconText: options.iconText }, ...prev.filter((t) => t.id !== id)].slice(0, 3));
    return id;
  };
  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));
  const dismissAll = () => setToasts([]);
  return { toasts, show, dismiss, dismissAll };
};

const styles = StyleSheet.create({
  stack: { position: "absolute", top: 16, left: 16, right: 16, zIndex: 100, gap: SPACING.sm },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
    backgroundColor: COLORS.charcoal,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  icon: { fontSize: 16, lineHeight: 20, fontWeight: "700", width: 20, textAlign: "center" },
  body: { flex: 1 },
  close: { padding: 2 },
  closeText: { fontSize: 16, lineHeight: 20, fontWeight: "600" },
});

DesignToast.displayName = "DesignToast";
