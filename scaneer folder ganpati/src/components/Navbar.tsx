import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductCard } from '../types/card';
import { getCompanyInfo, type CompanyId } from '../lib/companies';
import { useResponsive } from '../utils/responsive';
import { THEME } from '../utils/theme';

interface NavbarProps {
  cards: ProductCard[];
  selectedCompanyId: CompanyId;
  onSwitchCompany: () => void;
  onOpenSettings?: () => void;
  onOpenRecycleBin?: () => void;
  recycleBinCount?: number;
  onSyncServer?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  selectedCompanyId,
  onSwitchCompany,
  onOpenSettings,
  onOpenRecycleBin,
  recycleBinCount = 0,
}) => {
  const { isSmallScreen, isLargeScreen } = useResponsive();
  const company = getCompanyInfo(selectedCompanyId);

  const titleSize = isSmallScreen ? 14 : isLargeScreen ? 18 : 16;
  const btnSize = isSmallScreen ? 36 : isLargeScreen ? 42 : 38;
  const iconSize = isSmallScreen ? 18 : isLargeScreen ? 22 : 20;

  return (
    <View style={styles.headerContainer}>
      <View style={styles.row}>
        {/* Brand / Company Header (Tap to Switch) */}
        <TouchableOpacity
          style={styles.brandGroup}
          onPress={onSwitchCompany}
          activeOpacity={0.75}
          accessibilityLabel="Switch Company"
        >
          <View style={styles.titleRow}>
            <Text
              style={[styles.title, { fontSize: titleSize }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {company?.name || 'GANPATI INVENTORY'}
            </Text>
            <View style={styles.switchChip}>
              <Ionicons name="swap-horizontal" size={11} color={THEME.primary} />
              <Text style={styles.switchChipText}>SWITCH</Text>
            </View>
          </View>
          <Text style={styles.tagline} numberOfLines={1}>
            {company?.tagline || 'Tap to switch company profile'}
          </Text>
        </TouchableOpacity>

        {/* Action Buttons */}
        <View style={styles.actionsRow}>
          {onOpenRecycleBin && (
            <TouchableOpacity
              style={[styles.actionBtn, { width: btnSize, height: btnSize, borderRadius: btnSize / 3 }]}
              onPress={onOpenRecycleBin}
              activeOpacity={0.7}
              accessibilityLabel="Recycle Bin"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Ionicons name="trash-bin-outline" size={iconSize} color={THEME.textOnDark} />
              {recycleBinCount > 0 && (
                <View style={styles.badgeCount}>
                  <Text style={styles.badgeCountText}>
                    {recycleBinCount > 99 ? '99+' : recycleBinCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {onSwitchCompany && (
            <TouchableOpacity
              style={[styles.actionBtn, { width: btnSize, height: btnSize, borderRadius: btnSize / 3 }]}
              onPress={onSwitchCompany}
              activeOpacity={0.7}
              accessibilityLabel="Switch Company"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Ionicons name="business-outline" size={iconSize} color={THEME.textOnDark} />
            </TouchableOpacity>
          )}

          {onOpenSettings && (
            <TouchableOpacity
              style={[styles.actionBtn, { width: btnSize, height: btnSize, borderRadius: btnSize / 3 }]}
              onPress={onOpenSettings}
              activeOpacity={0.7}
              accessibilityLabel="Server Settings"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Ionicons name="settings-outline" size={iconSize} color={THEME.textOnDark} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: THEME.primary,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    elevation: 6,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flex: 1,
    marginRight: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: {
    color: THEME.textOnDark,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  switchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: THEME.softBg,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  switchChipText: {
    color: THEME.primary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  tagline: {
    color: 'rgba(248, 243, 238, 0.75)',
    fontSize: 10.5,
    fontStyle: 'italic',
    marginTop: 3,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(248, 243, 238, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(248, 243, 238, 0.3)',
    position: 'relative',
  },
  badgeCount: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: THEME.error,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: THEME.primary,
  },
  badgeCountText: {
    color: THEME.white,
    fontSize: 9,
    fontWeight: '900',
  },
});
