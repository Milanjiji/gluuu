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
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from "react-native";
import {
  COLORS,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
} from "../design";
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
} from "../components";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const IS_TABLET = SCREEN_WIDTH > 768;

export const DesignTemplateScreen = () => {
  const [isDark, setIsDark] = useState(false);
  const [activeBottomTab, setActiveBottomTab] = useState("dashboard");
  const [sidebarActive, setSidebarActive] = useState("dashboard");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isToastVisible, setIsToastVisible] = useState(false);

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

  const triggerToast = () => {
    setIsToastVisible(true);
    setTimeout(() => setIsToastVisible(false), 2500);
  };

  return (
    <View style={[styles.root, { backgroundColor: isDark ? COLORS.bgPageDark : COLORS.bgPageLight }]}>
      <DesignHeader
        theme={theme}
        onThemeToggle={toggleTheme}
        onNotificationPress={triggerToast}
        onProfilePress={() => {}}
        onSignOut={() => {}}
        userName="Gluuu User"
        isSignedIn={true}
      />

      <View style={styles.contentWrapper}>
        {IS_TABLET ? (
          <View style={styles.tabletLayout}>
            <DesignSidebar
              activeItem={sidebarActive}
              onItemPress={setSidebarActive}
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
                isToastVisible={isToastVisible}
                setIsToastVisible={setIsToastVisible}
                triggerToast={triggerToast}
              />
              <BottomFloatingBar
                activeTab={activeBottomTab}
                onTabPress={setActiveBottomTab}
                showFAB={true}
                onFABPress={triggerToast}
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
              isToastVisible={isToastVisible}
              setIsToastVisible={setIsToastVisible}
              triggerToast={triggerToast}
            />
            <BottomFloatingBar
              activeTab={activeBottomTab}
              onTabPress={setActiveBottomTab}
              showFAB={true}
              onFABPress={triggerToast}
            />
          </View>
        )}
      </View>

      <DesignModal
        visible={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Confirm System Migration"
        message="This will re-index all schemas under the Dusty Purple (#6B5B7B) theme and enforce 2px border radius across all generated tables and inputs."
        cancelTitle="Cancel"
        confirmTitle="Proceed & Apply"
        onConfirm={() => {
          setIsModalOpen(false);
          triggerToast();
        }}
      />

      <DesignToast
        visible={isToastVisible}
        message="Migration applied with 2px borders!"
        onDismiss={() => setIsToastVisible(false)}
      />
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
  isToastVisible,
  setIsToastVisible,
  triggerToast,
}) => {
  const bgSurface = isDark ? COLORS.bgSurfaceDark : COLORS.bgSurfaceLight;
  const textMain = isDark ? COLORS.textMainDark : COLORS.textMainLight;
  const textMuted = isDark ? COLORS.textMutedDark : COLORS.textMutedLight;
  const borderSubtle = isDark ? COLORS.borderSubtleDark : COLORS.borderSubtleLight;
  const bgElevated = isDark ? COLORS.bgElevatedDark : COLORS.bgElevatedLight;

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
      style={styles.scrollView}
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Color Palette</Text>
        <View style={styles.paletteRow}>
          <View style={[styles.swatch, { backgroundColor: COLORS.dustyPurple }]}>
            <Text style={styles.swatchLabel}>Dusty Purple</Text>
            <Text style={styles.swatchValue}>#6B5B7B</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.charcoal }]}>
            <Text style={styles.swatchLabel}>Charcoal</Text>
            <Text style={styles.swatchValue}>#28282E</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.gold }]}>
            <Text style={styles.swatchLabel}>Gold</Text>
            <Text style={styles.swatchValue}>#F2C14E</Text>
          </View>
        </View>
        <View style={styles.paletteRow}>
          <View style={[styles.swatch, { backgroundColor: COLORS.dustyPurpleSubtle }]}>
            <Text style={styles.swatchLabel}>Dusty Subtle</Text>
            <Text style={styles.swatchValue}>#F4F0F7</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.charcoalSubtle }]}>
            <Text style={styles.swatchLabel}>Charcoal Subtle</Text>
            <Text style={styles.swatchValue}>#F0EFF2</Text>
          </View>
          <View style={[styles.swatch, { backgroundColor: COLORS.goldSubtle }]}>
            <Text style={styles.swatchLabel}>Gold Subtle</Text>
            <Text style={styles.swatchValue}>#FEF9EC</Text>
          </View>
        </View>
        <Text style={styles.hint}>Strict 2px border radius on every surface.</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Buttons</Text>
        <View style={styles.buttonRow}>
          <DesignButton variant="primary" title="Primary (Gold)" onPress={() => {}} />
          <DesignButton variant="brand" title="Brand (Purple)" onPress={() => {}} />
          <DesignButton variant="secondary" title="Secondary" onPress={() => {}} />
          <DesignButton variant="outline" title="Outline" onPress={() => {}} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cards & Badges</Text>
        <View style={styles.cardRow}>
          <DesignCard style={styles.cardItem}>
            <Text style={styles.cardText}>Default Card</Text>
          </DesignCard>
          <DesignCard style={[styles.cardItem, { borderColor: COLORS.dustyPurple }]}>
            <Text style={[styles.cardText, { color: COLORS.dustyPurple }]}>Brand Card</Text>
          </DesignCard>
        </View>
        <View style={styles.badgeRow}>
          <DesignBadge>Default</DesignBadge>
          <DesignBadge variant="gold">Gold</DesignBadge>
          <DesignBadge variant="dusty">Dusty</DesignBadge>
          <DesignBadge variant="subtle">Subtle</DesignBadge>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Inputs</Text>
        <DesignInput label="Email" helperText="We'll never share your email." value={textVal} onChangeText={setTextVal} theme={theme} />
        <DesignInput label="Password" helperText="Minimum 8 characters." value={password} onChangeText={setPassword} secureTextEntry={showPassword} theme={theme} />
        <DesignInput label="Disabled Input" value="Readonly System Parameter (Locked)" disabled theme={theme} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Toggles</Text>
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Gold Active</Text>
          <DesignToggle value={toggleGold} onValueChange={setToggleGold} activeColor={COLORS.gold} theme={theme} />
        </View>
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Purple Active</Text>
          <DesignToggle value={togglePurple} onValueChange={setTogglePurple} activeColor={COLORS.dustyPurple} theme={theme} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Custom Dropdown</Text>
        <DesignDropdown label="Select protocol" value={protocolItems[0].value} items={protocolItems} onValueChange={() => {}} theme={theme} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Role Selection (Custom Menu)</Text>
        <View style={styles.roleList}>
          {rolesList.map((role) => {
            const isSelected = selectedRole === role.id;
            return (
              <TouchableOpacity key={role.id} onPress={() => setSelectedRole(role.id)} style={[styles.roleItem, isSelected && styles.roleItemActive]}>
                <View style={styles.roleContent}>
                  <Text style={[styles.roleLabel, isSelected && styles.roleLabelActive]}>{role.label}</Text>
                  <Text style={styles.roleDept}>{role.dept}</Text>
                </View>
                {isSelected && <Text style={styles.roleCheck}>&#10004;</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Segmented Control</Text>
        <View style={styles.segmented}>
          {["grid", "list", "table"].map((view) => (
            <TouchableOpacity key={view} onPress={() => {}} style={[styles.segmentedItem, selectedPlan === view && styles.segmentedItemActive]}>
              <Text style={[styles.segmentedLabel, selectedPlan === view && styles.segmentedLabelActive]}>{view}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Radio Selection Cards (Von Restorff)</Text>
        <View style={styles.planRow}>
          <View style={[styles.planCard, selectedPlan === "standard" && styles.planCardActive]}>
            <Text style={styles.planName}>Starter Cloud</Text>
            <Text style={styles.planPrice}>$19<span style={styles.planPriceSmall}>/mo</span></Text>
            <Text style={styles.planDesc}>Core computing, single node database.</Text>
          </View>
          <View style={[styles.planCard, selectedPlan === "pro" && styles.planCardActive]}>
            <View style={styles.planBadge}>Recommended</View>
            <Text style={styles.planName}>Professional</Text>
            <Text style={styles.planPrice}>$49<span style={styles.planPriceSmall}>/mo</span></Text>
            <Text style={styles.planDesc}>Advanced features, priority support.</Text>
          </View>
          <View style={[styles.planCard, selectedPlan === "enterprise" && styles.planCardActive]}>
            <Text style={styles.planName}>Enterprise</Text>
            <Text style={styles.planPrice}>$99<span style={styles.planPriceSmall}>/mo</span></Text>
            <Text style={styles.planDesc}>Custom solutions, dedicated infra.</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Range Slider</Text>
        <View style={styles.sliderRow}>
          <Text style={styles.sliderLabel}>Memory Allocation</Text>
          <Text style={styles.sliderValue}>{sliderVal}%</Text>
        </View>
        <View style={styles.sliderTrack}>
          <View style={[styles.sliderFill, { width: `${sliderVal}%` }]} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Modal Dialog</Text>
        <DesignButton variant="brand" title="Open Migration Modal" onPress={() => setIsModalOpen(true)} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Toast Notification</Text>
        <DesignButton variant="primary" title="Show Toast" onPress={triggerToast} />
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Gluuu React Native Template</Text>
        <Text style={styles.footerText}>Border Radius: 2px</Text>
        <Text style={styles.footerText}>Dusty Purple • Charcoal • Gold</Text>
        <Text style={styles.footerHint}>All rules saved in design tokens for future AI agents.</Text>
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
    fontSize: TYPOGRAPHY.xs,
    fontWeight: "800",
    fontFamily: "monospace",
    textTransform: "uppercase",
    letterSpacing: 1,
    color: COLORS.textMuted,
    marginBottom: SPACING.sm,
  },
  hint: { fontSize: TYPOGRAPHY.xs, color: COLORS.textMuted, fontStyle: "italic", marginTop: SPACING.xs },
  paletteRow: { flexDirection: "row", gap: SPACING.sm, marginBottom: SPACING.sm },
  swatch: { width: 80, height: 80, borderRadius: RADIUS, borderWidth: 1, borderColor: COLORS.borderSubtle, alignItems: "center", justifyContent: "center" },
  swatchLabel: { fontSize: TYPOGRAPHY.xs, fontWeight: "700", color: COLORS.textMain, marginTop: SPACING.xs },
  swatchValue: { fontSize: TYPOGRAPHY.xs, fontFamily: "monospace", color: COLORS.textMuted },
  buttonRow: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  cardRow: { flexDirection: "row", gap: SPACING.sm },
  cardItem: { width: 140, height: 100, alignItems: "center", justifyContent: "center" },
  cardText: { fontSize: TYPOGRAPHY.md, color: COLORS.textMain },
  badgeRow: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: SPACING.md, marginVertical: SPACING.xs },
  toggleLabel: { fontSize: TYPOGRAPHY.md, color: COLORS.textMain },
  roleList: { paddingHorizontal: SPACING.md },
  roleItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: SPACING.sm, borderWidth: 1, borderColor: COLORS.borderSubtle, borderRadius: RADIUS, marginBottom: SPACING.xs, backgroundColor: COLORS.bgSurfaceLight },
  roleItemActive: { borderColor: COLORS.dustyPurple, backgroundColor: `${COLORS.dustyPurple}0A` },
  roleContent: { flex: 1 },
  roleLabel: { fontSize: TYPOGRAPHY.md, color: COLORS.textMain },
  roleDept: { fontSize: TYPOGRAPHY.xs, color: COLORS.textMuted, fontFamily: "monospace" },
  roleCheck: { color: COLORS.dustyPurple, fontWeight: "800" },
  segmented: { flexDirection: "row", backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.borderSubtle, borderRadius: RADIUS, padding: 2, marginHorizontal: SPACING.md },
  segmentedItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: SPACING.xs, borderRadius: RADIUS },
  segmentedItemActive: { backgroundColor: COLORS.dustyPurple },
  segmentedLabel: { fontSize: TYPOGRAPHY.xs, fontWeight: "600", color: COLORS.textMuted, textAlign: "center" },
  segmentedLabelActive: { color: "#FFFFFF" },
  planRow: { flexDirection: "row", gap: SPACING.sm, paddingHorizontal: SPACING.md },
  planCard: { flex: 1, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.borderSubtle, borderRadius: RADIUS, backgroundColor: COLORS.bgSurfaceLight },
  planCardActive: { borderColor: COLORS.gold, backgroundColor: `${COLORS.gold}0A`, borderWidth: 2 },
  planBadge: { position: "absolute", top: -SPACING.xs, right: SPACING.sm, backgroundColor: COLORS.gold, paddingHorizontal: SPACING.sm, paddingVertical: 1, borderRadius: RADIUS },
  planName: { fontSize: TYPOGRAPHY.xs, fontWeight: "700", color: COLORS.textMain, marginBottom: SPACING.xs },
  planPrice: { fontSize: TYPOGRAPHY.xl, fontWeight: "800", fontFamily: "monospace", color: COLORS.textMain },
  planPriceSmall: { fontSize: TYPOGRAPHY.xs, color: COLORS.textMuted },
  planDesc: { fontSize: TYPOGRAPHY.xs, color: COLORS.textMuted, marginTop: SPACING.xs, lineHeight: 18 },
  sliderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: SPACING.md, marginBottom: SPACING.xs },
  sliderLabel: { fontSize: TYPOGRAPHY.md, fontWeight: "600", color: COLORS.textMain },
  sliderValue: { fontSize: TYPOGRAPHY.md, fontWeight: "800", fontFamily: "monospace", color: COLORS.dustyPurple },
  sliderTrack: { height: 4, backgroundColor: COLORS.bgElevated, borderRadius: RADIUS, overflow: "hidden", marginHorizontal: SPACING.md },
  sliderFill: { height: 4, backgroundColor: COLORS.dustyPurple, borderRadius: RADIUS },
  footer: { padding: SPACING.lg, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, alignItems: "center", gap: SPACING.xs },
  footerText: { fontSize: TYPOGRAPHY.xs, fontWeight: "600", color: COLORS.textMain, fontFamily: "monospace" },
  footerHint: { fontSize: TYPOGRAPHY.xs, color: COLORS.textMuted, textAlign: "center" },
});

DesignTemplateInline.displayName = "DesignTemplateInline";
