/**
 * DesignTemplateScreen.js
 * =======================
 * Gluuu Design System Template Screen (React Native CLI).
 *
 * This is the VISIBLE design template page for the mobile app.
 * It mirrors the web DesignSystemShowcasePage at
 * apps/web/app/page.tsx and serves as the single source of truth
 * for any AI agent or developer working on this app.
 *
 * HOW TO USE AS AI AGENT REFERENCE:
 * - Import colors from: ../../design (COLORS, RADIUS, SPACING, etc.)
 * - Import components from: ../../components
 * - Never hardcode hex colors, border-radius, or spacing values.
 * - Strict 2px border radius (RADIUS = 2) on every surface.
 * - Palette: Dusty Purple (#6B5B7B), Charcoal (#28282E), Gold (#F2C14E).
 */

import React, { useState } from "react";
import {
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
  Dimensions,
} from "react-native";
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  TEXT_STYLES,
  TYPOGRAPHY,
} from "../design";
import { themes } from "../design/theme";
import {
  DesignButton,
  DesignCard,
  DesignBadge,
  DesignInput,
  DesignToggle,
  DesignDropdown,
  DesignSidebar,
  BottomFloatingBar,
  DesignHeader,
  DesignModal,
  DesignToast,
  useToasts,
} from "../components";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const IS_TABLET = SCREEN_WIDTH > 768;

export const DesignTemplateScreen = () => {
  const [isDark, setIsDark] = useState(false);
  const [activeBottomTab, setActiveBottomTab] = useState("dashboard");
  const [sidebarActive, setSidebarActive] = useState("dashboard");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { toasts, show: showToast, dismiss: dismissToast } = useToasts();

  const theme = isDark ? "dark" : "light";

  const toggleTheme = () => setIsDark((prev) => !prev);

  // ---- Form states (mirror web showcase) ----
  const [textVal, setTextVal] = useState("john.doe@enterprise.io");
  const [password, setPassword] = useState("Secur3P@ssw0rd");
  const [showPassword, setShowPassword] = useState(false);
  const [numberCount, setNumberCount] = useState(12);
  const [selectedRole, setSelectedRole] = useState("developer");
  const [toggleGold, setToggleGold] = useState(true);
  const [togglePurple, setTogglePurple] = useState(true);
  const [sliderVal, setSliderVal] = useState(65);
  const [selectedPlan, setSelectedPlan] = useState("pro");

  const rolesList = [
    { id: "developer", label: "Lead Software Engineer", dept: "Engineering" },
    { id: "designer", label: "Senior Product Designer", dept: "Design Systems" },
    { id: "product", label: "Head of Product", dept: "Strategy" },
    { id: "devops", label: "Site Reliability Engineer", dept: "Infrastructure" },
  ];

  const protocolItems = [
    { label: "https://", value: "https://" },
    { label: "http://", value: "http://" },
  ];

  const triggerToast = () =>
    showToast({
      title: "Migration applied",
      body: "2px borders enforced across all surfaces.",
      variant: "success",
    });

  return (
    <View style={[styles.root, { backgroundColor: isDark ? COLORS.bgPageDark : COLORS.bgPageLight }]}>
      <DesignHeader
        theme={theme}
        isDark={isDark}
        onThemeToggle={toggleTheme}
        onBellPress={triggerToast}
        onProfilePress={() => {}}
        onSignIn={() => {}}
        userName="Gluuu User"
      />

      <View style={styles.contentWrapper}>
        {IS_TABLET ? (
          <View style={styles.tabletLayout}>
            <DesignSidebar
              activeItem={sidebarActive}
              onNavigate={setSidebarActive} theme={theme}
              collapsed={false}
            />
            <View style={styles.tabletMain}>
              <DesignTemplateInline
                isDark={isDark}
                theme={theme}
                toggleTheme={toggleTheme}
                textVal={textVal}
                setTextVal={setTextVal}
                password={password}
                setPassword={setPassword}
                showPassword={showPassword}
                selectedRole={selectedRole}
                setSelectedRole={setSelectedRole}
                rolesList={rolesList}
                toggleGold={toggleGold}
                setToggleGold={setToggleGold}
                togglePurple={togglePurple}
                setTogglePurple={setTogglePurple}
                sliderVal={sliderVal}
                setSliderVal={setSliderVal}
                selectedPlan={selectedPlan}
                setSelectedPlan={setSelectedPlan}
                protocolItems={protocolItems}
                isModalOpen={isModalOpen}
                setIsModalOpen={setIsModalOpen}
                triggerToast={triggerToast}
              />
              <BottomFloatingBar
                activeTab={activeBottomTab}
                onTabPress={setActiveBottomTab}
                onCreatePress={triggerToast}
                theme={theme}
              />
            </View>
          </View>
        ) : (
          <View style={styles.mobileMain}>
            <DesignTemplateInline
              isDark={isDark}
              theme={theme}
              toggleTheme={toggleTheme}
              textVal={textVal}
              setTextVal={setTextVal}
              password={password}
              setPassword={setPassword}
              showPassword={showPassword}
              selectedRole={selectedRole}
              setSelectedRole={setSelectedRole}
              rolesList={rolesList}
              toggleGold={toggleGold}
              setToggleGold={setToggleGold}
              togglePurple={togglePurple}
              setTogglePurple={setTogglePurple}
              sliderVal={sliderVal}
              setSliderVal={setSliderVal}
              selectedPlan={selectedPlan}
              setSelectedPlan={setSelectedPlan}
              protocolItems={protocolItems}
              isModalOpen={isModalOpen}
              setIsModalOpen={setIsModalOpen}
              triggerToast={triggerToast}
            />
            <BottomFloatingBar
              activeTab={activeBottomTab}
              onTabPress={setActiveBottomTab}
              onCreatePress={triggerToast}
              theme={theme}
            />
          </View>
        )}
      </View>

      <DesignModal
        visible={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Confirm System Migration"
        message="This will re-index all schemas under the Dusty Purple (#6B5B7B) theme and enforce 2px border radius across all generated tables and inputs."
        cancelLabel="Cancel"
        confirmLabel="Proceed & Apply"
        theme={theme}
        onConfirm={() => {
          setIsModalOpen(false);
          triggerToast();
        }}
      />

      <DesignToast toasts={toasts} onDismiss={dismissToast} />
    </View>
  );
};

/**
 * DesignTemplateInline
 * --------------------
 * Inline content of the design template screen (extracted for reuse).
 */

const DesignTemplateInline = ({
  isDark,
  theme,
  toggleTheme,
  textVal,
  setTextVal,
  password,
  setPassword,
  showPassword,
  selectedRole,
  setSelectedRole,
  rolesList,
  toggleGold,
  setToggleGold,
  togglePurple,
  setTogglePurple,
  sliderVal,
  setSliderVal,
  selectedPlan,
  setSelectedPlan,
  protocolItems,
  isModalOpen,
  setIsModalOpen,
  triggerToast,
}) => {
  const t = themes[theme] || themes.light;
  const bgSurface = t.bgSurface;
  const textMain = t.textMain;
  const textMuted = t.textMuted;
  const borderSubtle = t.borderSubtle;
  const bgElevated = t.bgElevated;

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
      style={styles.scrollView}
    >
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Color Palette</Text>
        <View style={styles.paletteRow}>
          <View style={[styles.swatch, { backgroundColor: COLORS.dustyPurple }]}>
            <Text style={[styles.swatchLabel, { color: "#FFFFFF" }]}>Dusty Purple</Text>
            <Text style={[styles.swatchValue, { color: "#FFFFFF" }]}>#6B5B7B</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.charcoal }]}>
            <Text style={[styles.swatchLabel, { color: "#FFFFFF" }]}>Charcoal</Text>
            <Text style={[styles.swatchValue, { color: COLORS.gold }]}>#28282E</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.gold }]}>
            <Text style={[styles.swatchLabel, { color: COLORS.charcoal }]}>Gold</Text>
            <Text style={[styles.swatchValue, { color: COLORS.charcoal }]}>#F2C14E</Text>
          </View>
        </View>
        <View style={styles.paletteRow}>
          <View style={[styles.swatch, { backgroundColor: t.dustyPurpleSubtle }]}>
            <Text style={[styles.swatchLabel, { color: textMain }]}>Dusty Subtle</Text>
            <Text style={[styles.swatchValue, { color: textMuted }]}>#F4F0F7</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: t.charcoalSubtle }]}>
            <Text style={[styles.swatchLabel, { color: textMain }]}>Charcoal Subtle</Text>
            <Text style={[styles.swatchValue, { color: textMuted }]}>#F0EFF2</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: t.goldSubtle }]}>
            <Text style={[styles.swatchLabel, { color: textMain }]}>Gold Subtle</Text>
            <Text style={[styles.swatchValue, { color: textMuted }]}>#FEF9EC</Text>
          </View>
        </View>
        <Text style={[styles.hint, { color: textMuted }]}>Strict 2px border radius on every surface.</Text>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Buttons</Text>
        <View style={styles.buttonRow}>
          <DesignButton variant="primary" title="Primary (Gold)" onPress={() => {}} theme={theme} />
          <DesignButton variant="brand" title="Brand (Purple)" onPress={() => {}} theme={theme} />
          <DesignButton variant="secondary" title="Secondary" onPress={() => {}} theme={theme} />
          <DesignButton variant="outline" title="Outline" onPress={() => {}} theme={theme} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Cards & Badges</Text>
        <View style={styles.cardRow}>
          <DesignCard theme={theme} style={styles.cardItem}>
            <Text style={styles.cardText}>Default Card</Text>
          </DesignCard>
          <DesignCard theme={theme} style={[styles.cardItem, { borderColor: COLORS.dustyPurple }]}>
            <Text style={[styles.cardText, { color: COLORS.dustyPurple }]}>Brand Card</Text>
          </DesignCard>
        </View>
        <View style={styles.badgeRow}>
          <DesignBadge theme={theme}>Default</DesignBadge>
          <DesignBadge theme={theme} variant="gold">Gold</DesignBadge>
          <DesignBadge theme={theme} variant="dusty">Dusty</DesignBadge>
          <DesignBadge theme={theme} variant="subtle">Subtle</DesignBadge>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Inputs</Text>
        <DesignInput label="Email" helperText="We'll never share your email." value={textVal} onChangeText={setTextVal} theme={theme} />
        <DesignInput label="Password" helperText="Minimum 8 characters." value={password} onChangeText={setPassword} secureTextEntry theme={theme} />
        <DesignInput label="Disabled Input" value="Readonly System Parameter (Locked)" editable={false} theme={theme} />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Toggles</Text>
        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: textMain }]}>Gold Active</Text>
          <DesignToggle value={toggleGold} onValueChange={setToggleGold} variant="gold" theme={theme} accessibilityLabel="Gold toggle" />
        </View>
        <View style={styles.toggleRow}>
          <Text style={[styles.toggleLabel, { color: textMain }]}>Purple Active</Text>
          <DesignToggle value={togglePurple} onValueChange={setTogglePurple} variant="purple" theme={theme} accessibilityLabel="Purple toggle" />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Custom Dropdown</Text>
        <DesignDropdown label="Select protocol" value={protocolItems[0].value} options={protocolItems} onChange={() => {}} theme={theme} />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Role Selection (Custom Menu)</Text>
        <View style={styles.roleList}>
          {rolesList.map((role) => {
            const isSelected = selectedRole === role.id;
            return (
              <Pressable key={role.id} accessibilityRole="button" accessibilityState={{ selected: isSelected }} onPress={() => setSelectedRole(role.id)} style={({ pressed }) => [styles.roleItem, { borderColor: borderSubtle, backgroundColor: bgSurface }, isSelected && styles.roleItemActive, pressed && { opacity: 0.85 }]}>
                <View style={styles.roleContent}>
                  <Text style={[styles.roleLabel, { color: textMain }, isSelected && styles.roleLabelActive]}>{role.label}</Text>
                  <Text style={[styles.roleDept, { color: textMuted }]}>{role.dept}</Text>
                </View>
                {isSelected && <Text style={styles.roleCheck}>\u2713</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Segmented Control</Text>
        <View style={styles.segmented}>
          {["grid", "list", "table"].map((view) => (
            <Pressable key={view} accessibilityRole="tab" accessibilityState={{ selected: selectedPlan === view }} onPress={() => setSelectedPlan(view)} style={({ pressed }) => [styles.segmentedItem, selectedPlan === view && styles.segmentedItemActive, pressed && { opacity: 0.85 }]}>
              <Text style={[styles.segmentedLabel, { color: textMuted }, selectedPlan === view && styles.segmentedLabelActive]}>{view}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Radio Selection Cards (Von Restorff)</Text>
        <View style={styles.planRow}>
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: selectedPlan === "standard" }} onPress={() => setSelectedPlan("standard")} style={({ pressed }) => [styles.planCard, { borderColor: borderSubtle, backgroundColor: bgSurface }, selectedPlan === "standard" && styles.planCardActive, pressed && { opacity: 0.9 }]}>
            <Text style={[styles.planName, { color: textMain }]}>Starter Cloud</Text>
            <Text style={[styles.planPrice, { color: textMain }]}>$19<Text style={[styles.planPriceSmall, { color: textMuted }]}>/mo</Text></Text>
            <Text style={[styles.planDesc, { color: textMuted }]}>Core computing, single node database.</Text>
          </Pressable>
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: selectedPlan === "pro" }} onPress={() => setSelectedPlan("pro")} style={({ pressed }) => [styles.planCard, { borderColor: borderSubtle, backgroundColor: bgSurface }, selectedPlan === "pro" && styles.planCardActive, pressed && { opacity: 0.9 }]}>
            <View style={styles.planBadge}>
              <Text style={styles.planBadgeText}>Recommended</Text>
            </View>
            <Text style={[styles.planName, { color: textMain }]}>Professional</Text>
            <Text style={[styles.planPrice, { color: textMain }]}>$49<Text style={[styles.planPriceSmall, { color: textMuted }]}>/mo</Text></Text>
            <Text style={[styles.planDesc, { color: textMuted }]}>Advanced features, priority support.</Text>
          </Pressable>
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: selectedPlan === "enterprise" }} onPress={() => setSelectedPlan("enterprise")} style={({ pressed }) => [styles.planCard, { borderColor: borderSubtle, backgroundColor: bgSurface }, selectedPlan === "enterprise" && styles.planCardActive, pressed && { opacity: 0.9 }]}>
            <Text style={[styles.planName, { color: textMain }]}>Enterprise</Text>
            <Text style={[styles.planPrice, { color: textMain }]}>$99<Text style={[styles.planPriceSmall, { color: textMuted }]}>/mo</Text></Text>
            <Text style={[styles.planDesc, { color: textMuted }]}>Custom solutions, dedicated infra.</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Range Slider</Text>
        <View style={styles.sliderRow}>
          <Text style={[styles.sliderLabel, { color: textMain }]}>Memory Allocation</Text>
          <Text style={styles.sliderValue}>{sliderVal}%</Text>
        </View>
        <View style={[styles.sliderTrack, { backgroundColor: bgElevated }]}>
          <View style={[styles.sliderFill, { width: `${sliderVal}%` }]} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Modal Dialog</Text>
        <DesignButton variant="brand" title="Open Migration Modal" onPress={() => setIsModalOpen(true)} theme={theme} />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: textMain }]}>Toast Notification</Text>
        <DesignButton variant="primary" title="Show Toast" onPress={triggerToast} theme={theme} />
      </View>

      <View style={[styles.footer, { borderTopColor: borderSubtle }]}>
        <Text style={[styles.footerText, { color: textMain }]}>Gluuu React Native Template</Text>
        <Text style={[styles.footerText, { color: textMain }]}>Border Radius: 2px</Text>
        <Text style={[styles.footerText, { color: textMain }]}>Dusty Purple • Charcoal • Gold</Text>
        <Text style={[styles.footerHint, { color: textMuted }]}>All rules saved in design tokens for future AI agents.</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollView: { flex: 1 },
  contentWrapper: { flex: 1 },
  tabletLayout: { flexDirection: "row", flex: 1 },
  tabletMain: { flex: 1 },
  mobileMain: { flex: 1 },
  section: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  sectionTitle: {
    ...TEXT_STYLES.sectionTitle,
    marginBottom: SPACING.sm,
  },
  hint: { ...TEXT_STYLES.helper, fontStyle: "italic", marginTop: SPACING.xs },
  paletteRow: { flexDirection: "row", gap: SPACING.sm, marginBottom: SPACING.sm },
  swatch: { width: 80, height: 80, borderRadius: RADIUS, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  swatchLabel: { ...TEXT_STYLES.buttonSm, fontWeight: "700", marginTop: SPACING.xs },
  swatchValue: { ...TEXT_STYLES.monoMicro },
  buttonRow: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  cardRow: { flexDirection: "row", gap: SPACING.sm },
  cardItem: { width: 140, height: 100, alignItems: "center", justifyContent: "center" },
  cardText: { ...TEXT_STYLES.input },
  badgeRow: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: SPACING.md, marginVertical: SPACING.xs },
  toggleLabel: { ...TEXT_STYLES.input },
  roleList: { paddingHorizontal: SPACING.md },
  roleItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: SPACING.sm, borderWidth: 1, borderRadius: RADIUS, marginBottom: SPACING.xs },
  roleItemActive: { borderColor: COLORS.dustyPurple, backgroundColor: `${COLORS.dustyPurple}0A` },
  roleContent: { flex: 1 },
  roleLabel: { ...TEXT_STYLES.input },
  roleDept: { ...TEXT_STYLES.monoMicro },
  roleCheck: { color: COLORS.dustyPurple, fontWeight: "800" },
  segmented: { flexDirection: "row", borderWidth: 1, borderRadius: RADIUS, padding: 2, marginHorizontal: SPACING.md },
  segmentedItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: SPACING.xs, borderRadius: RADIUS },
  segmentedItemActive: { backgroundColor: COLORS.dustyPurple },
  segmentedLabel: { ...TEXT_STYLES.buttonSm, textAlign: "center" },
  segmentedLabelActive: { color: "#FFFFFF" },
  planRow: { flexDirection: "row", gap: SPACING.sm, paddingHorizontal: SPACING.md },
  planCard: { flex: 1, padding: SPACING.md, borderWidth: 1, borderRadius: RADIUS },
  planCardActive: { borderColor: COLORS.gold, backgroundColor: `${COLORS.gold}0A`, borderWidth: 2 },
  planBadge: { position: "absolute", top: -SPACING.xs, right: SPACING.sm, backgroundColor: COLORS.gold, paddingHorizontal: SPACING.sm, paddingVertical: 1, borderRadius: RADIUS },
  planBadgeText: { fontSize: TYPOGRAPHY.xs, fontWeight: "700", color: COLORS.charcoal },
  planName: { ...TEXT_STYLES.buttonSm, fontWeight: "700", marginBottom: SPACING.xs },
  planPrice: { ...TEXT_STYLES.price },
  planPriceSmall: { ...TEXT_STYLES.priceSuffix },
  planDesc: { ...TEXT_STYLES.helper, marginTop: SPACING.xs },
  sliderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: SPACING.md, marginBottom: SPACING.xs },
  sliderLabel: { ...TEXT_STYLES.buttonSemibold },
  sliderValue: { ...TEXT_STYLES.input, fontWeight: "800", fontFamily: FONTS.mono },
  sliderTrack: { height: 4, borderRadius: RADIUS, overflow: "hidden", marginHorizontal: SPACING.md },
  sliderFill: { height: 4, backgroundColor: COLORS.dustyPurple, borderRadius: RADIUS },
  footer: { padding: SPACING.lg, borderTopWidth: 1, alignItems: "center", gap: SPACING.xs },
  footerText: { ...TEXT_STYLES.monoXs, fontWeight: "600" },
  footerHint: { ...TEXT_STYLES.helper, textAlign: "center" },
});

DesignTemplateInline.displayName = "DesignTemplateInline";
