import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  FlatList,
  Image,
  Alert,
  ActivityIndicator,
  BackHandler,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCompanyInfo, type CompanyId } from '../lib/companies';
import {
  getRecycleBinCards,
  restoreFromRecycleBin,
  permanentlyDeleteFromRecycleBin,
  emptyRecycleBin,
  getDaysRemaining,
  type DeletedProductCard,
} from '../utils/recycleBin';
import { deleteCardsFromCloud } from '../utils/serverStorage';
import { getStoredCards } from '../utils/storage';
import { useResponsive } from '../utils/responsive';

interface RecycleBinModalProps {
  visible: boolean;
  companyId?: CompanyId;
  onClose: () => void;
  onItemsRestored?: () => void;
  onCountChanged?: (count: number) => void;
}

const confirmAction = (
  title: string,
  message: string,
  confirmText: string,
  onConfirm: () => Promise<void> | void
) => {
  if (Platform.OS === 'web') {
    const ok = typeof window !== 'undefined' ? window.confirm(`${title}\n\n${message}`) : true;
    if (ok) void onConfirm();
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: confirmText,
      style: 'destructive',
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
};

const notifyUser = (title: string, message: string) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(`${title}: ${message}`);
    return;
  }
  Alert.alert(title, message);
};

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  visible,
  companyId,
  onClose,
  onItemsRestored,
  onCountChanged,
}) => {
  const { moderateScale, bottomContentInset } = useResponsive();
  const [deletedCards, setDeletedCards] = useState<DeletedProductCard[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible) {
      loadBin();
      if (Platform.OS !== 'web') {
        const onBackPress = () => {
          onClose();
          return true;
        };
        const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
        return () => sub.remove();
      }
    }
  }, [visible, companyId, onClose]);

  const loadBin = async () => {
    setLoading(true);
    try {
      const items = await getRecycleBinCards(companyId);
      setDeletedCards(items);
      if (onCountChanged) onCountChanged(items.length);
    } finally {
      setLoading(false);
    }
  };

  const syncActiveInventoryToCloud = async (deletedIds?: string[]) => {
    try {
      const activeCards = await getStoredCards(companyId);
      await deleteCardsFromCloud(activeCards, companyId);
      return { ok: true as const };
    } catch (err) {
      console.warn('Cloud delete sync failed:', err, deletedIds);
      return { ok: false as const, error: err };
    }
  };

  const handleRestoreItem = async (item: DeletedProductCard) => {
    try {
      const res = await restoreFromRecycleBin([item.id], companyId);
      setDeletedCards(res.remainingBin);
      if (onCountChanged) onCountChanged(res.remainingBin.length);
      if (onItemsRestored) onItemsRestored();
      notifyUser('Restored', `"${item.title}" restored to active inventory.`);
    } catch {
      notifyUser('Error', 'Failed to restore item.');
    }
  };

  const handlePermanentDeleteItem = (item: DeletedProductCard) => {
    confirmAction(
      'Permanent Deletion',
      `Are you sure you want to permanently delete "${item.title}"? This will also remove it from cloud/portal.`,
      'Delete Permanently',
      async () => {
        try {
          const remaining = await permanentlyDeleteFromRecycleBin([item.id], companyId);
          setDeletedCards(remaining);
          if (onCountChanged) onCountChanged(remaining.length);

          const syncRes = await syncActiveInventoryToCloud([item.id]);
          if (!syncRes.ok) {
            notifyUser(
              'Deleted Locally',
              `"${item.title}" bin se hat gaya, lekin cloud sync fail hua. Network/API check karein.`
            );
          }
        } catch {
          notifyUser('Error', 'Permanent delete failed.');
        }
      }
    );
  };

  const handleRestoreAll = () => {
    if (deletedCards.length === 0) return;
    confirmAction(
      'Restore All Items',
      `Restore all ${deletedCards.length} product(s) back to active inventory?`,
      'Restore All',
      async () => {
        try {
          const allIds = deletedCards.map((c) => c.id);
          const res = await restoreFromRecycleBin(allIds, companyId);
          setDeletedCards(res.remainingBin);
          if (onCountChanged) onCountChanged(res.remainingBin.length);
          if (onItemsRestored) onItemsRestored();
          notifyUser('Success', `Restored ${res.restoredCards.length} item(s) to catalog!`);
        } catch {
          notifyUser('Error', 'Failed to restore items.');
        }
      }
    );
  };

  const handleEmptyBin = () => {
    if (deletedCards.length === 0) return;
    const idsToDelete = deletedCards.map((c) => c.id);

    confirmAction(
      'Empty Recycle Bin',
      `Permanently delete all ${deletedCards.length} item(s) from device and sync cloud?`,
      'Empty Bin',
      async () => {
        try {
          await emptyRecycleBin(companyId);
          setDeletedCards([]);
          if (onCountChanged) onCountChanged(0);

          const syncRes = await syncActiveInventoryToCloud(idsToDelete);
          if (!syncRes.ok) {
            notifyUser(
              'Bin Emptied Locally',
              'Local bin clear ho gaya, lekin cloud sync fail hua.'
            );
          }
        } catch {
          notifyUser('Error', 'Failed to empty recycle bin.');
        }
      }
    );
  };

  const companyInfo = getCompanyInfo(companyId);
  const companyName = companyInfo?.name || companyId || 'Catalog';

  const renderItem = ({ item }: { item: DeletedProductCard }) => {
    const daysLeft = getDaysRemaining(item.deletedAt);
    const isUrgent = daysLeft <= 7;
    const imgUri = (item.images && item.images[0]) || item.imageUrl || '';

    return (
      <View style={styles.cardItem}>
        <View style={styles.thumbnailBox}>
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={styles.thumbnailImg} resizeMode="cover" />
          ) : (
            <View style={styles.noThumbnail}>
              <Ionicons name="shirt-outline" size={22} color="rgba(61,46,32,0.3)" />
            </View>
          )}
        </View>

        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <View style={[styles.daysLeftBadge, isUrgent ? styles.daysUrgent : styles.daysNormal]}>
              <Ionicons
                name={isUrgent ? 'time-outline' : 'hourglass-outline'}
                size={10}
                color={isUrgent ? '#DC2626' : '#D97706'}
              />
              <Text style={[styles.daysLeftText, isUrgent && styles.daysUrgentText]}>
                {daysLeft}d left
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              Item: <Text style={styles.metaBold}>{item.barcode || 'N/A'}</Text>
            </Text>
            {item.designNo ? (
              <Text style={styles.metaText}>
                Des: <Text style={styles.metaBold}>{item.designNo}</Text>
              </Text>
            ) : null}
            {item.vendorNumber ? (
              <Text style={styles.metaText}>
                V: <Text style={styles.metaBold}>{item.vendorNumber}</Text>
              </Text>
            ) : null}
            {item.size ? (
              <Text style={styles.metaText}>
                Size: <Text style={styles.metaBold}>{item.size}</Text>
              </Text>
            ) : null}
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.priceText}>
              {item.currency || '₹'} {item.price}
            </Text>
            <Text style={styles.categoryText}>
              {item.productType || item.category || 'Saree'}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.restoreBtn}
              onPress={() => handleRestoreItem(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-undo-outline" size={13} color="#5C4A38" />
              <Text style={styles.restoreBtnText}>Restore</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.deletePermanentlyBtn}
              onPress={() => handlePermanentDeleteItem(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={13} color="#DC2626" />
              <Text style={styles.deletePermanentlyBtnText}>Delete Forever</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="trash-bin-outline" size={20} color="#FFFFFF" />
            <View>
              <Text style={[styles.headerTitle, { fontSize: moderateScale(13.5) }]}>
                RECYCLE BIN ({deletedCards.length})
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {companyName} · Auto-purged after 60 days
              </Text>
            </View>
          </View>

          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {deletedCards.length > 0 && (
          <View style={styles.toolbar}>
            <TouchableOpacity
              style={styles.toolbarBtn}
              onPress={handleRestoreAll}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-undo-circle-outline" size={15} color="#5C4A38" />
              <Text style={styles.toolbarBtnTextRestore}>Restore All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.toolbarBtn, styles.toolbarBtnDanger]}
              onPress={handleEmptyBin}
              activeOpacity={0.7}
            >
              <Ionicons name="trash" size={15} color="#DC2626" />
              <Text style={styles.toolbarBtnTextDanger}>Empty Bin</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#5C4A38" />
          </View>
        ) : (
          <FlatList
            data={deletedCards}
            keyExtractor={(item: DeletedProductCard) => item.id}
            renderItem={renderItem}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: bottomContentInset + 20 },
            ]}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="trash-bin-outline" size={36} color="#7D6450" />
                </View>
                <Text style={styles.emptyTitle}>Recycle Bin is Empty</Text>
                <Text style={styles.emptySubtitle}>
                  Deleted products are kept here for 60 days so you can restore them anytime before they are permanently purged.
                </Text>
              </View>
            }
          />
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  header: {
    backgroundColor: '#5C4A38',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    color: '#DDD0C2',
    fontSize: 10,
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F8F3EE',
    borderBottomWidth: 1,
    borderColor: '#C9B9A8',
    gap: 10,
  },
  toolbarBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 5,
  },
  toolbarBtnDanger: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  toolbarBtnTextRestore: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  toolbarBtnTextDanger: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  listContent: {
    padding: 12,
    gap: 10,
  },
  cardItem: {
    flexDirection: 'row',
    backgroundColor: '#F8F3EE',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  thumbnailBox: {
    width: 80,
    height: 95,
    borderRadius: 10,
    backgroundColor: '#EDE5DA',
    overflow: 'hidden',
  },
  thumbnailImg: {
    width: '100%',
    height: '100%',
  },
  noThumbnail: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#5C4A38',
    flex: 1,
  },
  daysLeftBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  daysNormal: {
    backgroundColor: '#FEF3C7',
  },
  daysUrgent: {
    backgroundColor: '#FEE2E2',
  },
  daysLeftText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#92400E',
  },
  daysUrgentText: {
    color: '#991B1B',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaText: {
    fontSize: 9.5,
    color: '#7D6450',
  },
  metaBold: {
    fontWeight: '800',
    color: '#5C4A38',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#16A34A',
  },
  categoryText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#5C4A38',
    backgroundColor: '#EDE5DA',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  restoreBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  restoreBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  deletePermanentlyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  deletePermanentlyBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#DDD0C2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#5C4A38',
  },
  emptySubtitle: {
    fontSize: 11.5,
    color: 'rgba(61, 46, 32, 0.65)',
    textAlign: 'center',
    lineHeight: 16,
  },
});
