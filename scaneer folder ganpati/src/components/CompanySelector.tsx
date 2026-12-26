import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Image,
  Modal,
  TextInput,
  Alert,
  BackHandler,
  ToastAndroid,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  useCompanies,
  BRAND_ICON_OPTIONS,
  BRAND_COLOR_PRESETS,
  type CompanyId,
} from '../lib/companies';
import { useResponsive } from '../utils/responsive';
import { THEME } from '../utils/theme';

interface CompanySelectorProps {
  onSelectCompany: (companyId: CompanyId) => void;
}

export const CompanySelector: React.FC<CompanySelectorProps> = ({ onSelectCompany }) => {
  const { isSmallScreen, isShortScreen, moderateScale } = useResponsive();
  const { companyList, addCompany, deleteCompany } = useCompanies();

  // Add Brand Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandTagline, setNewBrandTagline] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>('pricetag-outline');
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let lastBackPress = 0;

    const onBackPress = () => {
      if (isAddModalOpen) {
        setIsAddModalOpen(false);
        return true;
      }

      const now = Date.now();
      if (now - lastBackPress < 2000) {
        BackHandler.exitApp();
        return true;
      }
      lastBackPress = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
      }
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isAddModalOpen]);

  const handleOpenAddModal = () => {
    setNewBrandName('');
    setNewBrandTagline('');
    setSelectedIcon('pricetag-outline');
    setSelectedColorIdx(0);
    setIsAddModalOpen(true);
  };

  const handleSaveBrand = async () => {
    const trimmed = newBrandName.trim();
    if (!trimmed) {
      Alert.alert('Missing Name', 'Please enter a brand or business name.');
      return;
    }

    setSaving(true);
    try {
      const colorPreset = BRAND_COLOR_PRESETS[selectedColorIdx] || BRAND_COLOR_PRESETS[0];
      const newSlug = await addCompany({
        name: trimmed,
        tagline: newBrandTagline.trim() || 'Custom Business Workspace',
        iconName: selectedIcon,
        iconBg: colorPreset.bg,
        iconColor: colorPreset.color,
      });

      setIsAddModalOpen(false);
      Alert.alert(
        'Brand Created',
        `"${trimmed.toUpperCase()}" workspace added successfully!`,
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Open Now',
            onPress: () => onSelectCompany(newSlug),
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to add custom brand.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBrand = (id: string, name: string) => {
    Alert.alert(
      'Delete Brand',
      `Are you sure you want to remove the "${name}" workspace profile? Stored scans will not be lost.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCompany(id);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not delete brand.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={THEME.background} />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isShortScreen && styles.scrollContentShort,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {/* Top Header Logo */}
          <View style={[styles.headerBox, isShortScreen && styles.headerBoxShort]}>
            <View style={[styles.logoBadge, isShortScreen && styles.logoBadgeShort]}>
              <Image
                source={require('../../logo.png')}
                style={{ width: isShortScreen ? 46 : 56, height: isShortScreen ? 46 : 56, borderRadius: 12 }}
                resizeMode="contain"
              />
            </View>
            <Text
              style={[
                styles.title,
                { fontSize: moderateScale(isSmallScreen ? 22 : 26) },
              ]}
            >
              Ganpati India
            </Text>
            <Text style={styles.subtitle}>
              Select or add a brand workspace to manage your products and scans
            </Text>
          </View>

          {/* Company Cards List */}
          <View style={styles.cardsList}>
            {companyList.map((company) => {
              const iconBg = company.iconBg || THEME.softBg;
              const iconColor = company.iconColor || THEME.accent;
              return (
                <TouchableOpacity
                  key={company.id}
                  activeOpacity={0.8}
                  onPress={() => onSelectCompany(company.id)}
                  style={[
                    styles.companyCard,
                    isSmallScreen && styles.companyCardSmall,
                  ]}
                >
                  <View style={styles.cardLeft}>
                    <View
                      style={[
                        styles.iconContainer,
                        { backgroundColor: iconBg },
                        isSmallScreen && styles.iconContainerSmall,
                      ]}
                    >
                      <Ionicons
                        name={(company.iconName as any) || 'pricetag-outline'}
                        size={isSmallScreen ? 20 : 24}
                        color={iconColor}
                      />
                    </View>
                    <View style={styles.textContainer}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[
                            styles.companyName,
                            { fontSize: moderateScale(isSmallScreen ? 13 : 15) },
                          ]}
                          numberOfLines={1}
                        >
                          {company.name}
                        </Text>
                        {company.isCustom && (
                          <View style={styles.customBadge}>
                            <Text style={styles.customBadgeText}>CUSTOM</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.companyTagline} numberOfLines={1}>
                        {company.tagline}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardRightActions}>
                    {company.isCustom && (
                      <TouchableOpacity
                        style={styles.deleteBrandBtn}
                        onPress={() => handleDeleteBrand(company.id, company.name)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={16} color={THEME.error} />
                      </TouchableOpacity>
                    )}
                    <Ionicons name="chevron-forward" size={18} color={THEME.accent} />
                  </View>
                </TouchableOpacity>
              );
            })}

            {/* Add Brand Action Card */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleOpenAddModal}
              style={[styles.addBrandCard, isSmallScreen && styles.companyCardSmall]}
            >
              <View style={styles.addBrandLeft}>
                <View style={styles.addIconCircle}>
                  <Ionicons name="add" size={22} color={THEME.primary} />
                </View>
                <View style={styles.textContainer}>
                  <Text
                    style={[
                      styles.addBrandTitle,
                      { fontSize: moderateScale(isSmallScreen ? 13 : 14.5) },
                    ]}
                  >
                    + Add New Brand
                  </Text>
                  <Text style={styles.addBrandSubtitle}>
                    Create a custom business workspace profile
                  </Text>
                </View>
              </View>
              <Ionicons name="arrow-forward-circle" size={22} color={THEME.primary} />
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <Text style={[styles.footerText, isShortScreen && styles.footerTextShort]}>
            Powered by Ganpati Textiles Group • Offline Mode Enabled
          </Text>
        </View>
      </ScrollView>

      {/* Add New Brand Modal */}
      <Modal visible={isAddModalOpen} animationType="slide" transparent={false} onRequestClose={() => setIsAddModalOpen(false)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              <Ionicons name="business-outline" size={20} color="#FFFFFF" />
              <Text style={styles.modalHeaderTitle}>ADD NEW BRAND WORKSPACE</Text>
            </View>
            <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            {/* Brand Name Input */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>BRAND / COMPANY NAME *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. ROYAL SILKS & FABRICS"
                placeholderTextColor={THEME.textHint}
                value={newBrandName}
                onChangeText={setNewBrandName}
                autoCapitalize="characters"
                autoFocus
              />
            </View>

            {/* Tagline / Subtitle */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>TAGLINE / SPECIALIZATION</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. Exclusive Designer Sarees & Suits"
                placeholderTextColor={THEME.textHint}
                value={newBrandTagline}
                onChangeText={setNewBrandTagline}
              />
            </View>

            {/* Icon Selector */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>SELECT BRAND ICON</Text>
              <View style={styles.iconsGrid}>
                {BRAND_ICON_OPTIONS.map((opt) => {
                  const isSel = selectedIcon === opt.name;
                  return (
                    <TouchableOpacity
                      key={opt.name}
                      style={[styles.iconChoiceBtn, isSel && styles.iconChoiceBtnActive]}
                      onPress={() => setSelectedIcon(opt.name)}
                    >
                      <Ionicons
                        name={opt.name as any}
                        size={20}
                        color={isSel ? '#FFFFFF' : THEME.primary}
                      />
                      <Text style={[styles.iconChoiceLabel, isSel && styles.iconChoiceLabelActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Color Palette Selector */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>SELECT COLOR THEME</Text>
              <View style={styles.colorPresetsRow}>
                {BRAND_COLOR_PRESETS.map((preset, idx) => {
                  const isSel = selectedColorIdx === idx;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.colorPresetPill,
                        { backgroundColor: preset.bg, borderColor: preset.color },
                        isSel && styles.colorPresetPillActive,
                      ]}
                      onPress={() => setSelectedColorIdx(idx)}
                    >
                      <View style={[styles.colorDot, { backgroundColor: preset.color }]} />
                      <Text style={[styles.colorPresetText, { color: preset.color }]}>
                        {preset.name}
                      </Text>
                      {isSel && <Ionicons name="checkmark-circle" size={14} color={preset.color} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={[styles.saveBrandBtn, saving && { opacity: 0.6 }]}
              onPress={handleSaveBrand}
              disabled={saving}
            >
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.saveBrandBtnText}>CREATE BRAND WORKSPACE</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 24,
  },
  scrollContentShort: {
    paddingVertical: 16,
  },
  content: {
    paddingHorizontal: 20,
    alignItems: 'center',
    width: '100%',
  },
  headerBox: {
    alignItems: 'center',
    marginBottom: 24,
    width: '100%',
  },
  headerBoxShort: {
    marginBottom: 14,
  },
  logoBadge: {
    width: 76,
    height: 76,
    borderRadius: 26,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    elevation: 8,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  logoBadgeShort: {
    width: 58,
    height: 58,
    borderRadius: 18,
    marginBottom: 8,
  },
  title: {
    fontWeight: '900',
    color: THEME.textPrimary,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    color: THEME.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 16,
    fontWeight: '500',
    maxWidth: 360,
  },
  cardsList: {
    width: '100%',
    maxWidth: 420,
    gap: 12,
  },
  companyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.surface,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: THEME.border,
    elevation: 2,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
  },
  companyCardSmall: {
    padding: 12,
    borderRadius: 14,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSmall: {
    width: 38,
    height: 38,
    borderRadius: 12,
  },
  textContainer: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  companyName: {
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: 0.3,
  },
  customBadge: {
    backgroundColor: THEME.softBg,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  customBadgeText: {
    fontSize: 8,
    fontWeight: '900',
    color: THEME.primary,
  },
  companyTagline: {
    fontSize: 10.5,
    color: THEME.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  cardRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteBrandBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  addBrandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    padding: 15,
    borderRadius: 18,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: THEME.border,
    marginTop: 4,
  },
  addBrandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  addIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: THEME.softBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: THEME.primary,
  },
  addBrandTitle: {
    fontWeight: '900',
    color: THEME.primary,
    letterSpacing: 0.3,
  },
  addBrandSubtitle: {
    fontSize: 10.5,
    color: THEME.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  footerText: {
    marginTop: 24,
    fontSize: 10.5,
    color: THEME.textHint,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  footerTextShort: {
    marginTop: 14,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalHeaderTitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  modalBody: {
    padding: 16,
  },
  formGroup: {
    marginBottom: 16,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  formInput: {
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: THEME.textPrimary,
    fontWeight: '700',
  },
  iconsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconChoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.border,
  },
  iconChoiceBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  iconChoiceLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  iconChoiceLabelActive: {
    color: '#FFFFFF',
  },
  colorPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorPresetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  colorPresetPillActive: {
    borderWidth: 2.5,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  colorPresetText: {
    fontSize: 11,
    fontWeight: '800',
  },
  saveBrandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.primary,
    paddingVertical: 15,
    borderRadius: 14,
    marginTop: 10,
    marginBottom: 30,
    elevation: 3,
  },
  saveBrandBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13.5,
    letterSpacing: 0.5,
  },
});
