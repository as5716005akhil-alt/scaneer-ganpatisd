import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductCard } from '../types/card';
import { type CompanyId } from '../lib/companies';
import { useResponsive } from '../utils/responsive';

interface HomeSnapshotProps {
  cards: ProductCard[];
  selectedCompanyId: CompanyId;
  onOpenScanner: () => void;
  onSelectTab: (tab: 'inventory' | 'export') => void;
  onSwitchCompany: () => void;
}

export const HomeSnapshot: React.FC<HomeSnapshotProps> = ({
  cards,
  onSelectTab,
}) => {
  const { isSmallScreen, bottomContentInset, moderateScale } = useResponsive();

  // Compute Stats
  const totalProducts = cards.length;

  const totalValue = cards.reduce((sum, c) => {
    const val = parseFloat(c.price.replace(/,/g, ''));
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const getMostUsedCategory = () => {
    if (cards.length === 0) return 'None';
    const counts: Record<string, number> = {};
    cards.forEach((c) => {
      const cat = c.category || 'General';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts).reduce((a, b) => (a[1] > b[1] ? a : b))[0];
  };

  const mostUsedCategory = getMostUsedCategory();

  return (
    <ScrollView
      style={styles.scrollContainer}
      contentContainerStyle={[styles.contentPadding, { paddingBottom: bottomContentInset }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { fontSize: moderateScale(17) }]}>
          Inventory Snapshot
        </Text>
        <Text style={styles.sectionSubtitle}>Real-time status of products and fabric catalog</Text>
      </View>

      {/* Stats Cards Grid */}
      <View style={styles.statsGrid}>
        {/* Total Valuation */}
        <View style={[styles.fullValuationCard, isSmallScreen && styles.fullValuationCardSmall]}>
          <View style={styles.valuationTextCol}>
            <Text style={styles.statLabel}>TOTAL VALUATION</Text>
            <Text
              style={[
                styles.valuationValue,
                { fontSize: moderateScale(isSmallScreen ? 21 : 25) },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              ₹{totalValue.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.statSubText}>Cumulated retail value of products</Text>
          </View>
          <View style={[styles.cashIconBox, isSmallScreen && styles.cashIconBoxSmall]}>
            <Ionicons name="cash-outline" size={isSmallScreen ? 24 : 28} color="#5C4A38" />
          </View>
        </View>

        {/* 2-column mini stats */}
        <View style={styles.miniStatsRow}>
          <TouchableOpacity
            style={[styles.miniStatCard, isSmallScreen && styles.miniStatCardSmall]}
            onPress={() => onSelectTab('inventory')}
            activeOpacity={0.8}
          >
            <View style={styles.miniIconBox}>
              <Ionicons name="cube-outline" size={18} color="#5C4A38" />
            </View>
            <View>
              <Text style={styles.statLabel}>TOTAL PRODUCTS</Text>
              <Text style={[styles.miniStatValue, { fontSize: moderateScale(19) }]}>
                {totalProducts}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={[styles.miniStatCard, isSmallScreen && styles.miniStatCardSmall]}>
            <View style={styles.miniIconBox}>
              <Ionicons name="pricetag-outline" size={18} color="#5C4A38" />
            </View>
            <View>
              <Text style={styles.statLabel}>TOP CATEGORY</Text>
              <Text
                style={[styles.miniStatValue, { fontSize: moderateScale(16) }]}
                numberOfLines={1}
              >
                {mostUsedCategory}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  contentPadding: {
    padding: 14,
    gap: 14,
  },
  sectionHeader: {
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontWeight: '800',
    color: '#5C4A38',
  },
  sectionSubtitle: {
    fontSize: 11.5,
    color: 'rgba(61, 46, 32, 0.65)',
    marginTop: 2,
  },
  statsGrid: {
    gap: 10,
  },
  fullValuationCard: {
    backgroundColor: '#F8F3EE',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 1,
  },
  fullValuationCardSmall: {
    padding: 12,
    borderRadius: 14,
  },
  valuationTextCol: {
    flex: 1,
    marginRight: 10,
  },
  statLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.6)',
    letterSpacing: 0.7,
  },
  valuationValue: {
    fontWeight: '900',
    color: '#5C4A38',
    marginTop: 2,
  },
  statSubText: {
    fontSize: 9.5,
    color: 'rgba(61, 46, 32, 0.5)',
    marginTop: 2,
  },
  cashIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#DDD0C2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cashIconBoxSmall: {
    width: 38,
    height: 38,
    borderRadius: 12,
  },
  miniStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniStatCard: {
    flex: 1,
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    justifyContent: 'space-between',
    minHeight: 100,
    elevation: 1,
  },
  miniStatCardSmall: {
    padding: 10,
    borderRadius: 14,
    minHeight: 90,
  },
  miniIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(201, 185, 168, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  miniStatValue: {
    fontWeight: '900',
    color: '#5C4A38',
    marginTop: 2,
  },
});
