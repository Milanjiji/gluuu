/**
 * App.js
 * ------
 * Gluuu React Native CLI app entry point.
 *
 * Renders the DesignTemplateScreen — the visible design template page
 * that mirrors the web DesignSystemShowcasePage. Any AI agent working
 * on this app should start here to understand the design system.
 *
 * Do NOT modify the web/Next.js side (apps/web). This file belongs to
 * the React Native CLI project at /Volumes/Personal/gluuu/gluuu.
 */

import React from "react";
import { SafeAreaView, StatusBar } from "react-native";
import { DesignTemplateScreen } from "./screens/DesignTemplateScreen";

export default function App() {
  return (
    <>
      <StatusBar barStyle="default" backgroundColor="#F8F7F9" />
      <SafeAreaView style={{ flex: 1 }}>
        <DesignTemplateScreen />
      </SafeAreaView>
    </>
  );
}
