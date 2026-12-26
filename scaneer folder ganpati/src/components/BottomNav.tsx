import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsive } from '../utils/responsive';
import { THEME } from '../utils/theme';

export type TabType = 'inventory' | 'manual' | 'scanner' | 'export';

interface BottomNavProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const { isSmallScreen, isLargeScreen, bottomNavPadding, width } = useResponsive();

  const iconSize = isSmallScreen ? 20 : isLargeScreen ? 24 : 22;
  const labelSize = isSmallScreen ? 9.5 : isLargeScreen ? 11.5 : 10.5;
  const navHeight = isSmallScreen ? 60 : isLargeScreen ? 68 : 64;

  const tabs = [
    { id: 'inventory' as TabType, label: 'Inventory', icon: 'cube-outline' as const, activeIcon: 'cube' as const },
    { id: 'manual' as TabType, label: 'Manual', icon: 'create-outline' as const, activeIcon: 'create' as const },
    { id: 'scanner' as TabType, label: 'Scan', icon: 'camera-outline' as const, activeIcon: 'camera' as const },
    { id: 'export' as TabType, label: 'Upload', icon: 'cloud-upload-outline' as const, activeIcon: 'cloud-upload' as const },
  ];

  return (
    <View style={[styles.navContainer, { paddingBottom: bottomNavPadding }]}>
      <View style={[styles.navBar, { height: navHeight, maxWidth: Math.min(width - 24, 500) }]}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              activeOpacity={0.75}
              onPress={() => onSelectTab(tab.id)}
              style={[styles.tabButton, isActive && styles.activeTabPill]}
            >
              <Ionicons
                name={(isActive ? tab.activeIcon : tab.icon) as any}
                size={iconSize}
                color={THEME.textOnDark}
                style={{ opacity: isActive ? 1 : 0.65 }}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  { fontSize: labelSize, opacity: isActive ? 1 : 0.65, fontWeight: isActive ? '800' : '500' },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  navContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingTop: 8,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: THEME.accent,
    width: '100%',
    borderRadius: 32,
    paddingHorizontal: 8,
    elevation: 12,
    shadowColor: THEME.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(201, 185, 168, 0.4)',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 24,
    gap: 3,
    minHeight: 48,
  },
  activeTabPill: {
    backgroundColor: THEME.primary,
    borderWidth: 1,
    borderColor: 'rgba(201, 185, 168, 0.4)',
  },
  tabLabel: {
    color: THEME.textOnDark,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
