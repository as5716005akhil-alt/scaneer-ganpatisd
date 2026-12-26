import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductCard } from '../types/card';
import { hasCardImage } from '../utils/imageUtils';
import { type CompanyId } from '../lib/companies';
import {
  getCatalogStatus,
  importCatalogFromServer,
  type CatalogStatus,
} from '../utils/serverStorage';

interface CatalogImportBannerProps {
  selectedCompanyId?: CompanyId;
  existingCards: ProductCard[];
  onCatalogImported: (newCards: ProductCard[]) => void;
  onOpenSettings?: () => void;
}

export const CatalogImportBanner: React.FC<CatalogImportBannerProps> = ({
  selectedCompanyId,
  existingCards,
  onCatalogImported,
  onOpenSettings,
}) => {
  const [status, setStatus] = useState<CatalogStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  useEffect(() => {
    checkStatus();
  }, [selectedCompanyId]);

  const checkStatus = async () => {
    setIsCheckingStatus(true);
    const s = await getCatalogStatus(selectedCompanyId);
    setStatus(s);
    setIsCheckingStatus(false);
  };

  const handleImport = async () => {
    setIsLoading(true);
    const res = await importCatalogFromServer(selectedCompanyId);
    setIsLoading(false);

    if (!res.success || !res.cards) {
      Alert.alert(
        'Catalogue Import Failed',
        `${res.message}\n\nMake sure:\n• The server is running (start-server.bat)\n• products.xlsx is in server_storage/master_catalog/ folder\n• Your phone is on the same Wi-Fi`,
        [
          { text: 'OK' },
          { text: 'Server Settings', onPress: onOpenSettings },
        ]
      );
      return;
    }

    if (res.cards.length === 0) {
      Alert.alert('Empty Catalogue', 'The master catalogue file has no product rows. Please check the xlsx file on the PC.');
      return;
    }

    // Merge: match by Article Number & Color composite key
    const getCardCompositeKey = (c: ProductCard) => {
      const b = (c.barcode || c.title || '').trim().toLowerCase();
      const col = (c.color || '').trim().toLowerCase();
      return col ? `${b}::${col}` : b;
    };

    const existingCardMap = new Map<string, ProductCard>();
    existingCards.forEach((c) => {
      const key = getCardCompositeKey(c);
      if (key) existingCardMap.set(key, c);
    });

    let newCount = 0;
    let updatedCount = 0;
    const mergedList: ProductCard[] = [];
    const processedKeys = new Set<string>();

    for (const incoming of res.cards) {
      const key = getCardCompositeKey(incoming);
      if (!key) {
        mergedList.push(incoming);
        newCount++;
        continue;
      }

      processedKeys.add(key);
      const existing = existingCardMap.get(key);

      if (existing) {
        // Update product details (category, stitch status, price, etc.) while preserving photos & notes
        mergedList.push({
          ...existing,
          title: incoming.title || existing.title,
          barcode: incoming.barcode || existing.barcode,
          designNo: incoming.designNo || existing.designNo,
          color: incoming.color || existing.color,
          size: incoming.size || existing.size,
          price: incoming.price || existing.price,
          vendorNumber: incoming.vendorNumber || existing.vendorNumber,
          productType: incoming.productType || incoming.category || 'Saree',
          category: incoming.category || incoming.productType || 'Saree',
          stitchStatus: incoming.stitchStatus || 'READYMADE',
          isFromCatalog: true,
        });
        updatedCount++;
      } else {
        mergedList.push(incoming);
        newCount++;
      }
    }

    // Preserve any custom scanned cards that were not in the catalogue
    for (const existing of existingCards) {
      const key = getCardCompositeKey(existing);
      if (key && !processedKeys.has(key)) {
        mergedList.push(existing);
      }
    }

    const msg = updatedCount > 0 && newCount > 0
      ? `Catalogue Synced!\n• Updated ${updatedCount} product(s) with latest categories & details.\n• Added ${newCount} new product(s).`
      : updatedCount > 0
      ? `Catalogue Synced!\nUpdated categories & details for all ${updatedCount} product(s) in inventory.`
      : `Added ${newCount} product(s) from master catalogue.\nTap any product card to add photos.`;

    onCatalogImported(mergedList);
    Alert.alert('Catalogue Synced', msg);
    checkStatus();
  };

  const catalogProductsInInventory = existingCards.filter((c) => c.isFromCatalog).length;
  const catalogProductsWithPhotos = existingCards.filter(
    (c) => c.isFromCatalog && hasCardImage(c)
  ).length;

  return (
    <View style={styles.container}>
      {/* Header row */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.iconBox}>
            <Ionicons name="grid-outline" size={16} color="#5C4A38" />
          </View>
          <View>
            <Text style={styles.headerTitle}>MASTER CATALOGUE</Text>
            <Text style={styles.headerSubtitle}>Import pre-filled products from PC</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={checkStatus} activeOpacity={0.7}>
          {isCheckingStatus
            ? <ActivityIndicator size="small" color="#5C4A38" />
            : <Ionicons name="refresh-outline" size={14} color="#5C4A38" />
          }
        </TouchableOpacity>
      </View>

      {/* Catalogue file status */}
      <View style={styles.statusRow}>
        {isCheckingStatus ? (
          <Text style={styles.statusText}>Checking catalogue on server…</Text>
        ) : status?.available ? (
          <View style={styles.availableInfo}>
            <View style={styles.availableDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.availableFilename} numberOfLines={1}>
                {status.filename || 'products.xlsx'}
              </Text>
              <Text style={styles.availableDetails}>
                {status.rowCount != null ? `${status.rowCount.toLocaleString()} products` : 'Ready'}
                {status.lastModified ? ` · Updated ${new Date(status.lastModified).toLocaleDateString()}` : ''}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.notAvailableRow}>
            <Ionicons name="alert-circle-outline" size={13} color="#DC2626" />
            <Text style={styles.notAvailableText}>
              {status?.message || 'No catalogue file found. Place products.xlsx in server_storage/master_catalog/ on the PC.'}
            </Text>
          </View>
        )}
      </View>

      {/* Progress bar for catalogue cards */}
      {catalogProductsInInventory > 0 && (
        <View style={styles.progressSection}>
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>
              Photos added: {catalogProductsWithPhotos}/{catalogProductsInInventory} products
            </Text>
            <Text style={styles.progressPercent}>
              {Math.round((catalogProductsWithPhotos / catalogProductsInInventory) * 100)}%
            </Text>
          </View>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(
                    (catalogProductsWithPhotos / catalogProductsInInventory) * 100
                  )}%` as any,
                },
              ]}
            />
          </View>
        </View>
      )}

      {/* Import button */}
      <TouchableOpacity
        style={[styles.importBtn, (!status?.available || isLoading) && styles.importBtnDisabled]}
        onPress={handleImport}
        disabled={!status?.available || isLoading}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <>
            <ActivityIndicator size="small" color="#F8F3EE" />
            <Text style={styles.importBtnText}>Importing catalogue… please wait</Text>
          </>
        ) : (
          <>
            <Ionicons name="cloud-download-outline" size={16} color="#F8F3EE" />
            <Text style={styles.importBtnText}>
              {catalogProductsInInventory > 0 ? 'SYNC CATALOGUE AGAIN' : 'IMPORT CATALOGUE'}
            </Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.hint}>
        Place your products.xlsx in{' '}
        <Text style={styles.hintMono}>server_storage/master_catalog/</Text>{' '}
        on your PC. Product details are locked — you only add photos.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F8F3EE',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
    padding: 16,
    gap: 12,
    elevation: 3,
    shadowColor: '#5C4A38',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EDE5DA',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: '#5C4A38',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 10,
    color: '#7D6450',
    marginTop: 1,
  },
  refreshBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  statusRow: {
    backgroundColor: '#EDE5DA',
    borderRadius: 10,
    padding: 10,
  },
  statusText: {
    fontSize: 11,
    color: '#7D6450',
    fontStyle: 'italic',
  },
  availableInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  availableDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16A34A',
  },
  availableFilename: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#3D2E20',
  },
  availableDetails: {
    fontSize: 10,
    color: '#7D6450',
    marginTop: 2,
  },
  notAvailableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  notAvailableText: {
    fontSize: 10.5,
    color: '#DC2626',
    flex: 1,
    lineHeight: 14,
  },
  progressSection: {
    gap: 5,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 10.5,
    color: '#5C4A38',
    fontWeight: '700',
  },
  progressPercent: {
    fontSize: 11,
    fontWeight: '900',
    color: '#7D6450',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#DDD0C2',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7D6450',
    borderRadius: 3,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5C4A38',
    borderRadius: 14,
    paddingVertical: 14,
    gap: 8,
    minHeight: 48,
  },
  importBtnDisabled: {
    backgroundColor: '#B8A898',
  },
  importBtnText: {
    color: '#F8F3EE',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  hint: {
    fontSize: 10,
    color: '#7D6450',
    lineHeight: 14,
  },
  hintMono: {
    fontFamily: 'monospace',
    fontWeight: '700',
  },
});
