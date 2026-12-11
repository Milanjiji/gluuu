/**
 * DesignModal.js
 * --------------
 * Gluuu modal dialog (React Native CLI).
 *
 * - Origin-aware: scales up from center with pop-in animation
 * - Strict 2px border radius
 * - Surface background, subtle border, shadow-2xl
 * - Close button (X) in header
 */

import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
} from "react-native";
import { COLORS, RADIUS, SPACING, TYPOGRAPHY, SHADOW } from "../design";

export const DesignModal = ({
  visible,
  onClose,
  title,
  message,
  cancelTitle = "Cancel",
  confirmTitle = "Confirm",
  onConfirm,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      onRequestClose={onClose}
      animationType="fade"
    >
      <View style={styles.backdrop} />
      <View style={styles.contentWrapper}>
        <View style={[styles.card, { borderColor: COLORS.borderSubtleLight }]}>
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Text style={styles.iconText}>!</Text>
            </View>
            <Text style={styles.modalTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeIcon}>&#10006;</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.modalMessage}>{message}</Text>
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>{cancelTitle}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onConfirm}
              style={styles.confirmButton}
            >
              <Text style={styles.confirmText}>{confirmTitle}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.md,
  },
  contentWrapper: {
    width: "100%",
    maxWidth: 300,
  },
  card: {
    backgroundColor: COLORS.bgSurfaceLight,
    borderWidth: 1,
    borderRadius: RADIUS,
    padding: SPACING.lg,
    ...SHADOW.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtleLight,
    paddingBottom: SPACING.sm,
    marginBottom: SPACING.md,
  },
  iconBox: {
    width: 24,
    height: 24,
    backgroundColor: COLORS.dustyPurple,
    borderRadius: RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: {
    color: "#FFFFFF",
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "800",
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.sm,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  closeButton: {
    padding: SPACING.xs,
    borderRadius: RADIUS,
  },
  closeIcon: {
    fontSize: TYPOGRAPHY.md,
    color: COLORS.textMuted,
  },
  modalMessage: {
    fontSize: TYPOGRAPHY.xs,
    color: COLORS.textMuted,
    lineHeight: 20,
    marginBottom: SPACING.md,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: SPACING.xs,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtleLight,
  },
  cancelButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderSubtleLight,
    borderRadius: RADIUS,
  },
  cancelText: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "600",
    color: COLORS.textMain,
  },
  confirmButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    backgroundColor: COLORS.gold,
    borderRadius: RADIUS,
  },
  confirmText: {
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "700",
    color: COLORS.charcoal,
  },
});

DesignModal.displayName = "DesignModal";