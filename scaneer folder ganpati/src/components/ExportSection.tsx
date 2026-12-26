import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductCard } from '../types/card';
import { saveCsvToPhoneStorage } from '../utils/csvExport';
import { hasCardImage } from '../utils/imageUtils';
import { type CompanyId } from '../lib/companies';
import {
  exportCardsToServer,
  importCardsFromServer,
  FIREBASE_RTDB_URL,
} from '../utils/serverStorage';
import { useResponsive } from '../utils/responsive';
import { CatalogImportBanner } from './CatalogImportBanner';

interface ExportSectionProps {
  cards: ProductCard[];
  selectedCompanyId?: CompanyId;
  onClearAll?: () => void;
  onImportCards?: (importedCards: ProductCard[], mode: 'replace' | 'merge') => void;
  onCatalogImported?: (newCards: ProductCard[]) => void;
  onOpenSettings?: () => void;
}

export const ExportSection: React.FC<ExportSectionProps> = ({
  cards,
  selectedCompanyId,
  onImportCards,
  onCatalogImported,
  onOpenSettings,
}) => {
  const { isSmallScreen, isLargeScreen, bottomContentInset, moderateScale, fontSm, fontMd } = useResponsive();
  const btnPadV = isSmallScreen ? 13 : isLargeScreen ? 16 : 14;
  const cardPad = isSmallScreen ? 12 : isLargeScreen ? 18 : 14;
  const [exportingCloud, setExportingCloud] = useState(false);
  const [importingCloud, setImportingCloud] = useState(false);

  const totalCount = cards.length;
  const cardsWithPhotos = cards.filter(hasCardImage);
  const withPhotosCount = cardsWithPhotos.length;
  const withoutPhotosCount = totalCount - withPhotosCount;

  const handleDownloadCsv = () => {
    if (totalCount === 0) {
      Alert.alert('Empty Inventory', 'No product cards available. Add products first!');
      return;
    }
    if (withPhotosCount === 0) {
      Alert.alert(
        'No Products with Photos',
        'Only products with photos can be exported to CSV.\n\nPlease add photos to your product cards first.'
      );
      return;
    }
    const skipNotice =
      withoutPhotosCount > 0
        ? `\n\n(${withoutPhotosCount} item(s) without photos will be excluded until photos are added).`
        : '';

    Alert.alert(
      'Download CSV to Phone',
      `Choose pricing option for CSV export (${withPhotosCount} products with photos):${skipNotice}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Without Price',
          onPress: async () => {
            const res = await saveCsvToPhoneStorage(cardsWithPhotos, false);
            if (res.message) Alert.alert('CSV Download', res.message);
          },
        },
        {
          text: 'With Price (₹)',
          onPress: async () => {
            const res = await saveCsvToPhoneStorage(cardsWithPhotos, true);
            if (res.message) Alert.alert('CSV Download', res.message);
          },
        },
      ]
    );
  };

  const handleExportToCloud = async () => {
    if (totalCount === 0) {
      Alert.alert('Empty Inventory', 'No inventory items available to sync.');
      return;
    }
    if (withPhotosCount === 0) {
      Alert.alert(
        'No Products with Photos',
        'Only products with photos will be synced to Cloud.\n\nPlease add photos to your product cards first, then sync.'
      );
      return;
    }

    setExportingCloud(true);
    const res = await exportCardsToServer(cardsWithPhotos, selectedCompanyId);
    setExportingCloud(false);

    if (res.success) {
      if (res.updatedCards && onImportCards) {
        onImportCards(res.updatedCards, 'replace');
      }
      const skipNote =
        withoutPhotosCount > 0
          ? `\n\nNote: ${withoutPhotosCount} item(s) without photos were skipped.`
          : '';
      Alert.alert(
        'Cloud Sync Complete',
        `${res.count} product(s) with Cloudinary photos synced to Firebase Cloud.${skipNote}`
      );
    } else {
      Alert.alert('Cloud Sync Failed', res.message);
    }
  };

  const handleImportFromCloud = async () => {
    setImportingCloud(true);
    const res = await importCardsFromServer(selectedCompanyId);
    setImportingCloud(false);

    if (!res.success || !res.cards) {
      Alert.alert('Cloud Load Failed', res.message);
      return;
    }

    if (res.cards.length === 0) {
      Alert.alert('Empty Cloud Data', 'Firebase Cloud has no saved inventory items.');
      return;
    }

    const fetchedCards = res.cards;

    Alert.alert(
      'Load Cloud Inventory',
      `Found ${fetchedCards.length} product item(s) on Firebase Cloud.\nHow would you like to update your inventory?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Merge (${fetchedCards.length} items)`,
          onPress: () => {
            if (onImportCards) onImportCards(fetchedCards, 'merge');
          },
        },
        {
          text: 'Replace All',
          style: 'destructive',
          onPress: () => {
            if (onImportCards) onImportCards(fetchedCards, 'replace');
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.contentPadding, { paddingBottom: bottomContentInset }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: moderateScale(18) }]}>Cloud Sync & Export</Text>
        <Text style={styles.subtitle}>
          Direct photo upload to Cloudinary and inventory sync to Firebase Realtime Database.
        </Text>
      </View>

      {totalCount > 0 && (
        <View style={styles.statusBannerContainer}>
          <View style={styles.statusBanner}>
            <View style={styles.statusItem}>
              <Ionicons name="images-outline" size={15} color="#16A34A" />
              <Text style={styles.statusLabelGreen}>
                {withPhotosCount} of {totalCount} Ready to Sync (With Photos)
              </Text>
            </View>
            {withoutPhotosCount > 0 && (
              <View style={styles.statusItemAwaiting}>
                <Ionicons name="time-outline" size={13} color="#D97706" />
                <Text style={styles.statusLabelAwaiting}>
                  {withoutPhotosCount} Awaiting Photos
                </Text>
              </View>
            )}
          </View>

          {withoutPhotosCount > 0 && (
            <View style={styles.photoFilterNotice}>
              <Ionicons name="information-circle-outline" size={15} color="#B45309" />
              <Text style={styles.photoFilterNoticeText}>
                <Text style={{ fontWeight: '800' }}>Photo requirement:</Text> Only products with photos are synced to Cloud and exported to CSV.
              </Text>
            </View>
          )}
        </View>
      )}

      <CatalogImportBanner
        selectedCompanyId={selectedCompanyId}
        existingCards={cards}
        onCatalogImported={(newCards) => {
          if (onCatalogImported) onCatalogImported(newCards);
        }}
        onOpenSettings={onOpenSettings}
      />

      <View style={[styles.serverCard, isSmallScreen && styles.serverCardSmall]}>
        <View style={styles.serverHeader}>
          <View style={styles.serverHeaderTitleGroup}>
            <Ionicons name="cloud-outline" size={18} color="#5C4A38" />
            <Text style={styles.serverTitle}>FIREBASE + CLOUDINARY CLOUD</Text>
          </View>
        </View>

        <View style={styles.serverConfigSummary}>
          <Text style={styles.serverUrlText} numberOfLines={1}>
            Database: <Text style={styles.boldText}>{FIREBASE_RTDB_URL}</Text>
          </Text>
          <Text style={styles.pathSubtext}>
            Direct internet sync (Cloudinary + Firebase RTDB)
          </Text>
        </View>

        <View style={[styles.serverActionRow, isSmallScreen && styles.serverActionRowStacked]}>
          <TouchableOpacity
            style={[styles.serverBtn, styles.serverExportBtn, { paddingVertical: btnPadV }]}
            onPress={handleExportToCloud}
            disabled={exportingCloud}
            activeOpacity={0.8}
          >
            {exportingCloud ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="cloud-upload-outline" size={isLargeScreen ? 18 : 16} color="#FFFFFF" />
                <Text style={[styles.serverBtnText, { fontSize: fontSm }]}>
                  SYNC TO CLOUD {withPhotosCount > 0 ? `(${withPhotosCount})` : ''}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.serverBtn, styles.serverImportBtn, { paddingVertical: btnPadV }]}
            onPress={handleImportFromCloud}
            disabled={importingCloud}
            activeOpacity={0.8}
          >
            {importingCloud ? (
              <ActivityIndicator color="#5C4A38" size="small" />
            ) : (
              <>
                <Ionicons name="cloud-download-outline" size={isLargeScreen ? 18 : 16} color="#5C4A38" />
                <Text style={[styles.serverImportBtnText, { fontSize: fontSm }]}>LOAD FROM CLOUD</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[styles.exportCard, { padding: cardPad }]}
          activeOpacity={0.8}
          onPress={handleDownloadCsv}
        >
          <View style={[styles.iconCircle, isLargeScreen && { width: 44, height: 44, borderRadius: 22 }]}>
            <Ionicons name="download-outline" size={isLargeScreen ? 26 : 22} color="#5C4A38" />
          </View>
          <Text style={[styles.cardTitle, { fontSize: fontMd, marginTop: 6 }]}>
            Download CSV to Phone {withPhotosCount > 0 ? `(${withPhotosCount})` : ''}
          </Text>
          <Text style={[styles.cardDesc, { fontSize: fontSm - 1 }]}>
            Saves CSV file (With or Without Price) for products with photos into device Downloads
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  contentPadding: {
    padding: 14,
    gap: 14,
  },
  header: {
    paddingHorizontal: 2,
  },
  title: {
    fontWeight: '900',
    color: '#5C4A38',
  },
  subtitle: {
    fontSize: 11.5,
    color: 'rgba(61, 46, 32, 0.65)',
    marginTop: 2,
  },
  statusBannerContainer: {
    gap: 8,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F3EE',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    padding: 10,
    gap: 8,
    flexWrap: 'wrap',
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 160,
    justifyContent: 'center',
  },
  statusLabelGreen: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#16A34A',
  },
  statusItemAwaiting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusLabelAwaiting: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#D97706',
  },
  photoFilterNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 8,
    gap: 7,
  },
  photoFilterNoticeText: {
    flex: 1,
    fontSize: 10.5,
    color: '#92400E',
    lineHeight: 14,
  },
  serverCard: {
    backgroundColor: '#F8F3EE',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#7D6450',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    gap: 14,
  },
  serverCardSmall: {
    padding: 12,
    borderRadius: 14,
    gap: 10,
  },
  serverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serverHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  serverTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: '#5C4A38',
    letterSpacing: 0.5,
  },
  serverConfigSummary: {
    backgroundColor: '#EDE5DA',
    padding: 10,
    borderRadius: 10,
    gap: 4,
  },
  serverUrlText: {
    fontSize: 10.5,
    color: '#5C4A38',
  },
  boldText: {
    fontWeight: '800',
  },
  pathSubtext: {
    fontSize: 9.5,
    color: 'rgba(61, 46, 32, 0.7)',
  },
  serverActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  serverActionRowStacked: {
    flexDirection: 'column',
  },
  serverBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 7,
    minHeight: 48,
  },
  serverExportBtn: {
    backgroundColor: '#5C4A38',
  },
  serverImportBtn: {
    backgroundColor: '#C9B9A8',
    borderWidth: 1,
    borderColor: '#7D6450',
  },
  serverBtnText: {
    color: '#F8F3EE',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  serverImportBtnText: {
    color: '#5C4A38',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  actionsContainer: {
    gap: 12,
  },
  exportCard: {
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(200, 217, 230, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#5C4A38',
    marginTop: 4,
  },
  cardDesc: {
    fontSize: 11,
    color: 'rgba(61, 46, 32, 0.65)',
    marginTop: 3,
    lineHeight: 15,
  },
});