import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Alert,
  BackHandler,
  ToastAndroid,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';

import type { ProductCard, ExtractedCardData, CardLayoutType } from './src/types/card';
import { type CompanyId, isValidCompanyId } from './src/lib/companies';
import {
  getStoredCards,
  addCardToStorage,
  deleteCardFromStorage,
  deleteMultipleCardsFromStorage,
  clearAllStoredCards,
  saveStoredCards,
} from './src/utils/storage';
import {
  importCardsFromServer,
  deleteCardsFromCloud,
  type BrandedProductCard,
} from './src/utils/serverStorage';
import { CompanySelector } from './src/components/CompanySelector';
import { Navbar } from './src/components/Navbar';
import { BottomNav, type TabType } from './src/components/BottomNav';
import { InventoryList } from './src/components/InventoryList';
import { ManualFormView } from './src/components/ManualFormView';
import { ExportSection } from './src/components/ExportSection';
import { RecycleBinModal } from './src/components/RecycleBinModal';
import { CameraScanner } from './src/components/CameraScanner';
import CloudSyncButton from './src/components/CloudSyncButton';
import { saveImageToFileSystem, migrateLegacyCards, localizeImportedCards } from './src/utils/imageUtils';
import { useGarmentTypes } from './src/utils/garmentTypes';
import { getRecycleBinCards } from './src/utils/recycleBin';

const STORAGE_COMPANY_KEY = 'ganpati_expo_selected_company';

const STITCH_STATUSES = [
  'READYMADE',
  'UNSTITCHED',
  'SEMI-STITCHED',
] as const;

function normalizeBrandKey(companyId?: string): string {
  return (companyId || 'ganpati-textiles').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getCardImages(card?: Partial<ProductCard> | null): string[] {
  if (!card) return [];
  const raw =
    Array.isArray(card.images) && card.images.length > 0
      ? card.images
      : card.imageUrl
      ? [card.imageUrl]
      : [];
  return raw.filter((img): img is string => typeof img === 'string' && img.trim().length > 0);
}

function filterCardsByBrand(cards: ProductCard[], companyId: string): BrandedProductCard[] {
  const targetBrand = normalizeBrandKey(companyId);
  return (cards as BrandedProductCard[]).filter((card) => {
    if (!card || typeof card !== 'object' || !card.id) return false;
    const cardBrand = card.companyId;
    if (!cardBrand) return true;
    return normalizeBrandKey(cardBrand) === targetBrand;
  });
}

function mergeCloudAndLocalCards(
  cloudCards: ProductCard[],
  localCards: ProductCard[],
  companyId: string
): BrandedProductCard[] {
  const targetBrand = normalizeBrandKey(companyId);
  const safeCloud = filterCardsByBrand(cloudCards, targetBrand);
  const safeLocal = filterCardsByBrand(localCards, targetBrand);
  const mergedMap = new Map<string, BrandedProductCard>();

  for (const cloudCard of safeCloud) {
    const cloudImgs = getCardImages(cloudCard);
    mergedMap.set(cloudCard.id, {
      ...cloudCard,
      companyId: targetBrand,
      imageUrl: cloudImgs[0] || '',
      images: cloudImgs,
    });
  }

  for (const localCard of safeLocal) {
    const localImgs = getCardImages(localCard);
    const existingCloud = mergedMap.get(localCard.id);

    if (!existingCloud) {
      mergedMap.set(localCard.id, {
        ...localCard,
        companyId: targetBrand,
        imageUrl: localImgs[0] || '',
        images: localImgs,
      });
    } else {
      const existingImgs = getCardImages(existingCloud);
      const bestImgs = existingImgs.length > 0 ? existingImgs : localImgs;
      mergedMap.set(localCard.id, {
        ...localCard,
        ...existingCloud,
        companyId: targetBrand,
        imageUrl: bestImgs[0] || '',
        images: bestImgs,
      });
    }
  }

  return Array.from(mergedMap.values());
}

export default function App() {
  const { garmentTypes } = useGarmentTypes();
  const [cards, setCards] = useState<ProductCard[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<CompanyId | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('inventory');
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [recycleBinCount, setRecycleBinCount] = useState(0);
  const [editingCardIsCatalog, setEditingCardIsCatalog] = useState(false);

  const [editingCard, setEditingCard] = useState<ExtractedCardData | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [productImages, setProductImages] = useState<string[]>([]);

  const [formPrice, setFormPrice] = useState('');
  const [formCurrency, setFormCurrency] = useState('₹');
  const [formBarcode, setFormBarcode] = useState('');
  const [formVendorNumber, setFormVendorNumber] = useState('');
  const [formItemCode1, setFormItemCode1] = useState('');
  const [formDesignNo, setFormDesignNo] = useState('');
  const [formColor, setFormColor] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formCardType, setFormCardType] = useState<CardLayoutType>('type2');
  const [formProductType, setFormProductType] = useState('Saree');
  const [formStitchStatus, setFormStitchStatus] = useState('READYMADE');
  const [formNotes, setFormNotes] = useState('');

  const handleCloseEditor = () => {
    setEditingCard(null);
    setEditingCardId(null);
    setEditingCardIsCatalog(false);
    setProductImages([]);
  };

  useEffect(() => {
    let lastBackPress = 0;

    const onBackPress = () => {
      if (isScanOpen) {
        setIsScanOpen(false);
        return true;
      }
      if (editingCard) {
        handleCloseEditor();
        return true;
      }
      if (isRecycleBinOpen) {
        setIsRecycleBinOpen(false);
        return true;
      }
      if (activeTab !== 'inventory') {
        setActiveTab('inventory');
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
  }, [isScanOpen, editingCard, isRecycleBinOpen, activeTab]);

  useEffect(() => {
    loadAppConfig();
  }, []);

  const loadCompanyCardsWithCloud = async (cId: CompanyId | string): Promise<ProductCard[]> => {
    const brandKey = normalizeBrandKey(cId);
    let loadedCards: ProductCard[] = filterCardsByBrand(await getStoredCards(brandKey), brandKey);

    let needsCategoryUpdate = false;
    loadedCards = loadedCards.map((c) => {
      const des = (c.designNo || '').toUpperCase();
      let inferredCategory = c.category;
      let inferredStitch = c.stitchStatus;

      if (!c.category || c.category === 'Saree' || c.category === 'General') {
        if (des.includes('LEHENGA')) {
          inferredCategory = 'Lehenga';
          inferredStitch = 'SEMI-STITCHED';
          needsCategoryUpdate = true;
        } else if (des.includes('GOWN')) {
          inferredCategory = 'Gown';
          inferredStitch = c.size?.toLowerCase() === 'free size' ? 'SEMI-STITCHED' : 'READYMADE';
          needsCategoryUpdate = true;
        } else if (des.includes('ANARKALI')) {
          inferredCategory = 'Anarkali';
          inferredStitch = c.size?.toLowerCase() === 'free size' ? 'SEMI-STITCHED' : 'READYMADE';
          needsCategoryUpdate = true;
        } else if (des.includes('KURTI')) {
          inferredCategory = 'Kurti';
          inferredStitch = 'READYMADE';
          needsCategoryUpdate = true;
        } else if (des.includes('PALAZZO')) {
          inferredCategory = 'Palazzo';
          inferredStitch = 'READYMADE';
          needsCategoryUpdate = true;
        } else if (des.includes('SHERWANI')) {
          inferredCategory = 'Sherwani';
          inferredStitch = 'READYMADE';
          needsCategoryUpdate = true;
        }
      }

      const stampedCard: BrandedProductCard = {
        ...(c as BrandedProductCard),
        companyId: brandKey,
      };

      if (needsCategoryUpdate && inferredCategory !== c.category) {
        return {
          ...stampedCard,
          category: inferredCategory,
          productType: inferredCategory,
          stitchStatus: inferredStitch || c.stitchStatus || 'READYMADE',
        };
      }
      return stampedCard;
    });

    if (needsCategoryUpdate) {
      await saveStoredCards(loadedCards, brandKey);
    }

    const { cards: migratedCards, migrated } = await migrateLegacyCards(loadedCards);
    if (migrated > 0) {
      loadedCards = filterCardsByBrand(migratedCards, brandKey).map((c) => ({
        ...c,
        companyId: brandKey,
      }));
      await saveStoredCards(loadedCards, brandKey);
      console.log(`[ImageMigration] Migrated ${migrated} cards from base64 to file-system storage.`);
    }

    try {
      const cloudRes = await importCardsFromServer(brandKey);
      if (cloudRes.success && Array.isArray(cloudRes.cards) && cloudRes.cards.length > 0) {
        const mergedCards = mergeCloudAndLocalCards(cloudRes.cards, loadedCards, brandKey);
        await saveStoredCards(mergedCards, brandKey);
        return mergedCards;
      }
    } catch (cloudErr) {
      console.warn('[CloudLoad] Could not merge cloud cards:', cloudErr);
    }

    return loadedCards;
  };

  const loadAppConfig = async () => {
    let activeCompany: CompanyId | null = null;
    try {
      const savedCompany = await AsyncStorage.getItem(STORAGE_COMPANY_KEY);
      if (savedCompany && isValidCompanyId(savedCompany)) {
        activeCompany = savedCompany as CompanyId;
        setSelectedCompanyId(activeCompany);
      }
    } catch (e) {
      console.warn('Failed to load saved company:', e);
    }

    const cId = activeCompany || 'ganpati-textiles';
    const finalCards = await loadCompanyCardsWithCloud(cId);
    setCards(finalCards);

    try {
      const binItems = await getRecycleBinCards(cId);
      setRecycleBinCount(binItems.length);
    } catch {}
  };

  const handleSelectCompany = async (id: CompanyId) => {
    setCards([]);
    setRecycleBinCount(0);
    setActiveTab('inventory');
    setSelectedCompanyId(id);
    try {
      await AsyncStorage.setItem(STORAGE_COMPANY_KEY, id);
      const companyCards = await loadCompanyCardsWithCloud(id);
      setCards(companyCards);
      const binItems = await getRecycleBinCards(id);
      setRecycleBinCount(binItems.length);
    } catch (e) {
      console.warn('Failed to save selected company:', e);
    }
  };

  const handleSwitchCompany = async () => {
    setCards([]);
    setRecycleBinCount(0);
    setActiveTab('inventory');
    setSelectedCompanyId(null);
    try {
      await AsyncStorage.removeItem(STORAGE_COMPANY_KEY);
    } catch (e) {
      console.warn('Failed to remove company:', e);
    }
  };

  const handleOpenScanner = () => {
    setIsScanOpen(true);
  };

  const handleScanComplete = async (data: ExtractedCardData, imageUri: string) => {
    setIsScanOpen(false);
    setEditingCardId(null);
    setEditingCardIsCatalog(false);
    setEditingCard(data);

    const savedUri = imageUri ? await saveImageToFileSystem(imageUri) : '';
    setProductImages(savedUri ? [savedUri] : []);

    const pType = data.productType || data.category || 'Saree';
    const sStatus = data.stitchStatus || 'READYMADE';
    const cType: CardLayoutType =
      data.cardType === 'type1' || data.cardType === 'type2' ? data.cardType : 'type2';

    setFormBarcode(data.barcode || '');
    setFormPrice(data.price || '');
    setFormCurrency(data.currency || '₹');
    setFormVendorNumber(data.vendorNumber || '');
    setFormItemCode1(data.itemCode1 || '');
    setFormDesignNo(data.designNo || '');
    setFormColor(data.color || '');
    setFormSize(data.size || '');
    setFormCardType(cType);
    setFormProductType(pType);
    setFormStitchStatus(sStatus);
    setFormNotes(data.rawText || '');
  };

  const handleOpenManualAdd = () => {
    setEditingCardId(null);
    setEditingCardIsCatalog(false);
    setEditingCard({
      title: '',
      price: '',
      currency: '₹',
      rawText: '',
      confidence: 100,
      barcode: '',
      category: 'Saree',
      productType: 'Saree',
      stitchStatus: 'READYMADE',
      vendorNumber: '',
      itemCode1: '',
      itemCode2: '',
      serialNo: '',
      designNo: '',
      color: '',
      size: '',
      cardType: 'type2',
    });
    setProductImages([]);
    setFormBarcode('');
    setFormPrice('');
    setFormCurrency('₹');
    setFormVendorNumber('');
    setFormItemCode1('');
    setFormDesignNo('');
    setFormColor('');
    setFormSize('');
    setFormCardType('type2');
    setFormProductType('Saree');
    setFormStitchStatus('READYMADE');
    setFormNotes('');
  };

  const handleEditCard = (card: ProductCard) => {
    setEditingCardId(card.id);
    setEditingCardIsCatalog(Boolean(card.isFromCatalog));
    const pType =
      card.productType ||
      (['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(card.category?.toUpperCase())
        ? 'Saree'
        : card.category || 'Saree');
    const sStatus =
      card.stitchStatus ||
      (['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(card.category?.toUpperCase())
        ? card.category
        : 'READYMADE');

    setEditingCard({
      title: card.title,
      price: card.price,
      currency: card.currency || '₹',
      rawText: card.notes || '',
      confidence: 100,
      barcode: card.barcode,
      category: pType,
      productType: pType,
      stitchStatus: sStatus,
      vendorNumber: card.vendorNumber || '',
      itemCode1: card.itemCode1 || '',
      itemCode2: '',
      serialNo: '',
      designNo: card.designNo || '',
      color: card.color || '',
      size: card.size || '',
      cardType: card.cardType || 'type2',
    });
    const imgs = getCardImages(card);
    setProductImages(imgs);
    setFormBarcode(card.barcode || card.title || '');
    setFormPrice(card.price);
    setFormCurrency(card.currency || '₹');
    setFormVendorNumber(card.vendorNumber || '');
    setFormItemCode1(card.itemCode1 || '');
    setFormDesignNo(card.designNo || '');
    setFormColor(card.color || '');
    setFormSize(card.size || '');
    setFormCardType(card.cardType || 'type2');
    setFormProductType(pType);
    setFormStitchStatus(sStatus);
    setFormNotes(card.notes || '');
  };

  const handleAddProductPhoto = async (source: 'camera' | 'gallery') => {
    if (productImages.length >= 4) {
      Alert.alert('Maximum Reached', 'You can upload up to 4 product photos per item.');
      return;
    }

    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Denied', 'Camera permission is required to take product photos.');
          return;
        }
        const resCam = await ImagePicker.launchCameraAsync({
          quality: 0.85,
          allowsEditing: false,
        });
        if (!resCam.canceled && resCam.assets && resCam.assets.length > 0) {
          const fileUri = await saveImageToFileSystem(resCam.assets[0].uri);
          setProductImages((prev) => [...prev, fileUri]);
        }
      } else {
        const resLib = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
          allowsEditing: false,
        });
        if (!resLib.canceled && resLib.assets && resLib.assets.length > 0) {
          const fileUri = await saveImageToFileSystem(resLib.assets[0].uri);
          setProductImages((prev) => [...prev, fileUri]);
        }
      }
    } catch (err) {
      console.warn('Error picking product photo:', err);
      Alert.alert('Upload Error', 'Could not add product photo.');
    }
  };

  const handleRemoveProductPhoto = (index: number) => {
    setProductImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveCard = async () => {
    if (!editingCardIsCatalog && productImages.length < 1) {
      Alert.alert('Product Photo Required', 'Please add at least 1 photo of the product before saving.');
      return;
    }

    const brandKey = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');

    if (editingCardId) {
      const existingCard = cards.find((c) => c.id === editingCardId);
      const autoTitle = formBarcode
        ? formDesignNo
          ? `${formDesignNo} - ${formBarcode}`
          : formBarcode
        : formDesignNo || 'Ganpati Product';
      const updatedCard: BrandedProductCard = {
        id: editingCardId,
        companyId: brandKey,
        title: autoTitle,
        price: formPrice || '0.00',
        currency: formCurrency || '₹',
        barcode: formBarcode || '',
        vendorNumber: formVendorNumber || '',
        itemCode1: formItemCode1 || '',
        itemCode2: '',
        serialNo: '',
        designNo: formDesignNo || '',
        color: formColor || '',
        size: formSize.trim(),
        cardType: formCardType || 'type2',
        productType: formProductType || 'Saree',
        stitchStatus: formStitchStatus || 'READYMADE',
        category: formProductType || 'Saree',
        imageUrl: productImages[0] || existingCard?.imageUrl || '',
        images: productImages.length > 0 ? productImages : existingCard?.images || [],
        scannedAt: existingCard?.scannedAt || new Date().toISOString(),
        notes: formNotes,
        isFromCatalog: existingCard?.isFromCatalog,
      };

      const updatedList = cards.map((c) => (c.id === editingCardId ? updatedCard : c));
      setCards(updatedList);
      await saveStoredCards(updatedList, brandKey);
      handleCloseEditor();
      setActiveTab('inventory');
      Alert.alert('Product Updated', `"${updatedCard.title}" has been updated in catalog.`);
    } else {
      const autoTitle = formBarcode
        ? formDesignNo
          ? `${formDesignNo} - ${formBarcode}`
          : formBarcode
        : formDesignNo || 'Ganpati Product';
      const newCard: BrandedProductCard = {
        id: `card-${Date.now()}`,
        companyId: brandKey,
        title: autoTitle,
        price: formPrice || '0.00',
        currency: formCurrency || '₹',
        barcode: formBarcode || '',
        vendorNumber: formVendorNumber || '',
        itemCode1: formItemCode1 || '',
        itemCode2: '',
        serialNo: '',
        designNo: formDesignNo || '',
        color: formColor || '',
        size: formSize.trim(),
        cardType: formCardType || 'type2',
        productType: formProductType || 'Saree',
        stitchStatus: formStitchStatus || 'READYMADE',
        category: formProductType || 'Saree',
        imageUrl: productImages[0],
        images: productImages,
        scannedAt: new Date().toISOString(),
        notes: formNotes,
      };

      const updated = await addCardToStorage(newCard, brandKey);
      setCards(updated);
      handleCloseEditor();
      setActiveTab('inventory');
      Alert.alert('Product Saved', `"${newCard.title}" added to inventory with ${productImages.length} photo(s).`);
    }
  };

  const handleDeleteCard = (id: string) => {
    setTimeout(() => {
      Alert.alert('Delete Product', 'Are you sure you want to delete this product from catalog?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
            const updated = await deleteCardFromStorage(id, cId);
            setCards(updated);
            const binItems = await getRecycleBinCards(cId);
            setRecycleBinCount(binItems.length);
            await deleteCardsFromCloud(updated, cId);
          },
        },
      ]);
    }, 250);
  };

  const handleDeleteCards = async (ids: string[]) => {
    const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
    const updated = await deleteMultipleCardsFromStorage(ids, cId);
    setCards(updated);
    const binItems = await getRecycleBinCards(cId);
    setRecycleBinCount(binItems.length);
    await deleteCardsFromCloud(updated, cId);
  };

  const handleClearAll = async () => {
    const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
    const cleared = await clearAllStoredCards(cId);
    setCards(cleared);
    await deleteCardsFromCloud(cleared, cId);
  };

  const handleCatalogImported = async (mergedCards: ProductCard[]) => {
    const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
    const brandCards = filterCardsByBrand(mergedCards, cId).map((c) => ({
      ...c,
      companyId: cId,
    }));
    await saveStoredCards(brandCards, cId);
    setCards(brandCards);
  };

  const handleImportCards = async (importedCards: ProductCard[], mode: 'replace' | 'merge') => {
    const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
    const scopedImported = filterCardsByBrand(importedCards, cId).map((c) => ({
      ...c,
      companyId: cId,
    }));

    if (mode === 'replace') {
      await saveStoredCards(scopedImported, cId);
      setCards(scopedImported);
      Alert.alert('Import Success', `Inventory updated! Displaying ${scopedImported.length} product(s) with photos.`);
    } else {
      const merged = mergeCloudAndLocalCards(scopedImported, cards, cId);
      await saveStoredCards(merged, cId);
      setCards(merged);
      Alert.alert('Import Success', `Inventory merged! Total items: ${merged.length} with photos.`);
    }

    localizeImportedCards(scopedImported)
      .then(async (localized) => {
        const scopedLocalized = filterCardsByBrand(localized, cId).map((c) => ({
          ...c,
          companyId: cId,
        }));
        if (mode === 'replace') {
          await saveStoredCards(scopedLocalized, cId);
          setCards(scopedLocalized);
        } else {
          const existing = await getStoredCards(cId);
          const mergedLoc = mergeCloudAndLocalCards(scopedLocalized, existing, cId);
          await saveStoredCards(mergedLoc, cId);
          setCards(mergedLoc);
        }
      })
      .catch(() => {});
  };

  const refreshCardsAfterCloudSync = async () => {
    const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
    const latest = await loadCompanyCardsWithCloud(cId);
    setCards(latest);
  };

  if (!selectedCompanyId) {
    return <CompanySelector onSelectCompany={handleSelectCompany} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#5C4A38" />

      <Navbar
        cards={cards}
        selectedCompanyId={selectedCompanyId}
        onSwitchCompany={handleSwitchCompany}
        onOpenSettings={() => setActiveTab('export')}
        onOpenRecycleBin={() => setIsRecycleBinOpen(true)}
        recycleBinCount={recycleBinCount}
      />

      <View style={styles.cloudSyncBar}>
        <Text style={styles.cloudSyncLabel}>Direct Cloud Sync (Cloudinary + Firebase)</Text>
        <CloudSyncButton
          companyId={selectedCompanyId}
          localStorageKey={`ganpatis_cards_${normalizeBrandKey(selectedCompanyId)}`}
          onSyncComplete={refreshCardsAfterCloudSync}
        />
      </View>

      <View style={styles.body}>
        {activeTab === 'inventory' && (
          <InventoryList
            cards={cards}
            selectedCompanyId={selectedCompanyId}
            onDeleteCard={handleDeleteCard}
            onDeleteCards={handleDeleteCards}
            onOpenScanner={handleOpenScanner}
            onEditCard={handleEditCard}
          />
        )}

        {activeTab === 'manual' && (
          <ManualFormView
            selectedCompanyId={selectedCompanyId}
            onCardSaved={(newCard) => {
              const cId = normalizeBrandKey(selectedCompanyId);
              const taggedCard: BrandedProductCard = {
                ...(newCard as BrandedProductCard),
                companyId: cId,
              };
              setCards((prev) => [taggedCard, ...prev]);
              setActiveTab('inventory');
            }}
          />
        )}

        {activeTab === 'export' && (
          <ExportSection
            cards={cards}
            selectedCompanyId={selectedCompanyId}
            onClearAll={handleClearAll}
            onImportCards={handleImportCards}
            onCatalogImported={handleCatalogImported}
            onOpenSettings={() => setActiveTab('export')}
          />
        )}
      </View>

      <CameraScanner
        visible={isScanOpen}
        onScanComplete={handleScanComplete}
        onCancel={() => setIsScanOpen(false)}
      />

      <RecycleBinModal
        visible={isRecycleBinOpen}
        companyId={selectedCompanyId}
        onClose={async () => {
          setIsRecycleBinOpen(false);
          const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
          const binItems = await getRecycleBinCards(cId);
          setRecycleBinCount(binItems.length);
        }}
        onCountChanged={(count: number) => {
          setRecycleBinCount(count);
        }}
        onItemsRestored={async () => {
          const cId = normalizeBrandKey(selectedCompanyId || 'ganpati-textiles');
          const updated = await getStoredCards(cId);
          setCards(filterCardsByBrand(updated, cId));
          const binItems = await getRecycleBinCards(cId);
          setRecycleBinCount(binItems.length);
        }}
      />

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'scanner') {
            handleOpenScanner();
          } else if (tab === 'manual') {
            handleOpenManualAdd();
          } else {
            setActiveTab(tab);
          }
        }}
      />

      <Modal visible={!!editingCard} animationType="slide" transparent={false} onRequestClose={handleCloseEditor}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleRow}>
              <Ionicons name="pricetag-outline" size={18} color="#FFFFFF" />
              <Text style={styles.modalHeaderTitle}>
                {editingCardId ? 'EDIT PRODUCT DETAILS' : 'PRODUCT DETAILS & PHOTOS'}
              </Text>
            </View>
            <TouchableOpacity onPress={handleCloseEditor}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {editingCardIsCatalog && (
              <View style={styles.catalogLockBanner}>
                <Ionicons name="lock-closed" size={13} color="#7C3AED" />
                <Text style={styles.catalogLockText}>
                  CATALOGUE PRODUCT — Details are locked. Add photos below.
                </Text>
              </View>
            )}

            <View style={styles.ocrInfoBox}>
              <View style={styles.ocrTagHeader}>
                <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                <Text style={styles.ocrTagHeaderText}>PRODUCT ENTRY</Text>
              </View>
              <Text style={styles.ocrDetailText}>
                Price: <Text style={styles.boldText}>{formCurrency} {formPrice || '0.00'}</Text>
                {formDesignNo ? ` · Design: ${formDesignNo}` : ''}
                {formColor ? ` · Colour: ${formColor}` : ''}
                {formBarcode ? ` · Item No: ${formBarcode}` : ''}
              </Text>
            </View>

            <View style={styles.photosSection}>
              <View style={styles.photoHeaderRow}>
                <Text style={styles.label}>PRODUCT PHOTOS ({productImages.length}/4) *</Text>
                <Text style={styles.photoSubLabel}>First image is catalog cover</Text>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalStrip}>
                {productImages.map((uri, idx) => (
                  <View key={idx} style={styles.photoThumbnailBox}>
                    <Image source={{ uri }} style={styles.photoThumbnailImage} />
                    {idx === 0 && (
                      <View style={styles.coverBadge}>
                        <Text style={styles.coverBadgeText}>COVER</Text>
                      </View>
                    )}
                    <TouchableOpacity
                      style={styles.removePhotoBtn}
                      onPress={() => handleRemoveProductPhoto(idx)}
                    >
                      <Ionicons name="close-circle" size={20} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                ))}

                {productImages.length < 4 && (
                  <View style={styles.addPhotoSlotGroup}>
                    <TouchableOpacity
                      style={styles.addPhotoBtn}
                      onPress={() => handleAddProductPhoto('camera')}
                    >
                      <Ionicons name="camera-outline" size={22} color="#2F4156" />
                      <Text style={styles.addPhotoBtnText}>TAKE PHOTO</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.addPhotoBtn}
                      onPress={() => handleAddProductPhoto('gallery')}
                    >
                      <Ionicons name="image-outline" size={22} color="#2F4156" />
                      <Text style={styles.addPhotoBtnText}>GALLERY</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>

              {productImages.length === 0 && (
                <View style={styles.warningBox}>
                  <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                  <Text style={styles.warningText}>
                    Please add at least 1 product photo before saving into catalog.
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.label}>ITEM NO / CODE *</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formBarcode || '—'}</Text></View>
            ) : (
              <TextInput
                style={styles.input}
                value={formBarcode}
                onChangeText={setFormBarcode}
                keyboardType="number-pad"
            //   placeholder="189563"
              />
            )}

            <Text style={styles.label}>DESIGN NO</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formDesignNo || '—'}</Text></View>
            ) : (
              <TextInput
                style={styles.input}
                value={formDesignNo}
                onChangeText={setFormDesignNo}
                //placeholder="e.g. D-101"
              />
            )}

            <View style={styles.rowTwoCols}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>COLOUR</Text>
                {editingCardIsCatalog ? (
                  <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formColor || '—'}</Text></View>
                ) : (
                  <TextInput
                    style={styles.input}
                    value={formColor}
                    onChangeText={setFormColor}
                    //placeholder="GREENN"
                    autoCapitalize="characters"
                  />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>SIZE</Text>
                {editingCardIsCatalog ? (
                  <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formSize || '—'}</Text></View>
                ) : (
                  <TextInput
                    style={styles.input}
                    value={formSize}
                    onChangeText={setFormSize}
                   // placeholder="e.g. XL, 40, Free Size"
                    autoCapitalize="characters"
                  />
                )}
              </View>
            </View>

            <Text style={styles.label}>PRICE (₹) *</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formPrice || '0.00'}</Text></View>
            ) : (
              <TextInput
                style={styles.input}
                value={formPrice}
                onChangeText={setFormPrice}
                keyboardType="numeric"
              //  placeholder="14830.00"
              />
            )}

            <Text style={styles.label}>VENDOR NO</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{formVendorNumber || '—'}</Text></View>
            ) : (
              <TextInput
                style={styles.input}
                value={formVendorNumber}
                onChangeText={setFormVendorNumber}
                autoCapitalize="characters"
                //placeholder="e.g. 1125 or VND-A"
              />
            )}

            <Text style={styles.label}>GARMENT TYPE *</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}>
                <Text style={styles.readOnlyText}>{formProductType || '—'}</Text>
              </View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catStrip}>
                {garmentTypes.map((type) => {
                  const isSel = formProductType.toLowerCase() === type.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[styles.catPill, isSel && styles.catPillActive]}
                      onPress={() => setFormProductType(type)}
                    >
                      <Text style={[styles.catText, isSel && styles.catTextActive]}>{type}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <Text style={styles.label}>STITCH STATUS</Text>
            {editingCardIsCatalog ? (
              <View style={styles.readOnlyField}>
                <Text style={styles.readOnlyText}>{formStitchStatus || '—'}</Text>
              </View>
            ) : (
              <View style={styles.stitchStatusRow}>
                {STITCH_STATUSES.map((status) => {
                  const isSel = formStitchStatus.toUpperCase() === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      style={[styles.stitchPill, isSel && styles.stitchPillActive]}
                      onPress={() => setFormStitchStatus(status)}
                    >
                      <Ionicons
                        name={isSel ? 'checkmark-circle' : 'ellipse-outline'}
                        size={13}
                        color={isSel ? '#FFFFFF' : '#64748B'}
                      />
                      <Text style={[styles.stitchText, isSel && styles.stitchTextActive]}>
                        {status}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              style={[styles.saveBtn, !editingCardIsCatalog && productImages.length < 1 && styles.saveBtnDisabled]}
              disabled={!editingCardIsCatalog && productImages.length < 1}
              onPress={handleSaveCard}
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>{editingCardId ? 'SAVE CHANGES' : 'SAVE PRODUCT TO CATALOG'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.rescanBtn} onPress={handleCloseEditor}>
              <Ionicons name="close-outline" size={16} color="#2F4156" />
              <Text style={styles.rescanBtnText}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  cloudSyncBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F3EE',
    borderBottomWidth: 1,
    borderBottomColor: '#C9B9A8',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  cloudSyncLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5C4A38',
  },
  body: {
    flex: 1,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#5C4A38',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  modalHeaderTitle: {
    color: '#F8F3EE',
    fontWeight: '900',
    fontSize: 12.5,
    letterSpacing: 0.5,
    flex: 1,
  },
  modalBody: {
    padding: 14,
  },
  ocrInfoBox: {
    backgroundColor: '#F8F3EE',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    marginBottom: 12,
    gap: 5,
  },
  ocrTagHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ocrTagHeaderText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#4A7C59',
    letterSpacing: 0.4,
  },
  ocrDetailText: {
    fontSize: 11.5,
    color: '#5C4A38',
  },
  boldText: {
    fontWeight: '800',
  },
  photosSection: {
    backgroundColor: '#F8F3EE',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    marginBottom: 12,
    gap: 8,
  },
  photoHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  photoSubLabel: {
    fontSize: 9.5,
    color: 'rgba(61, 46, 32, 0.5)',
  },
  horizontalStrip: {
    flexDirection: 'row',
    paddingVertical: 4,
  },
  photoThumbnailBox: {
    width: 90,
    height: 90,
    borderRadius: 14,
    marginRight: 10,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
  },
  photoThumbnailImage: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: '#5C4A38',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
  },
  coverBadgeText: {
    color: '#F8F3EE',
    fontSize: 8,
    fontWeight: '900',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#F8F3EE',
    borderRadius: 12,
  },
  addPhotoSlotGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  addPhotoBtn: {
    width: 90,
    height: 90,
    borderRadius: 14,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#C9B9A8',
    backgroundColor: 'rgba(200, 217, 230, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addPhotoBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#5C4A38',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FAECEC',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8B4B4',
  },
  warningText: {
    fontSize: 10.5,
    color: '#9B3A3A',
    fontWeight: '600',
    flex: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.7)',
    marginTop: 10,
    marginBottom: 5,
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: '#F8F3EE',
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#5C4A38',
    fontWeight: '600',
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 8,
  },
  catStrip: {
    flexDirection: 'row',
    marginVertical: 6,
  },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#F8F3EE',
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
    marginRight: 8,
  },
  catPillActive: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  catText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7D6450',
  },
  catTextActive: {
    color: '#F8F3EE',
  },
  stitchStatusRow: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 6,
  },
  stitchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F8F3EE',
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
  },
  stitchPillActive: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  stitchText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#7D6450',
  },
  stitchTextActive: {
    color: '#F8F3EE',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#5C4A38',
    paddingVertical: 17,
    borderRadius: 16,
    marginTop: 22,
  },
  saveBtnDisabled: {
    backgroundColor: '#B8A898',
  },
  saveBtnText: {
    color: '#F8F3EE',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
    backgroundColor: '#F8F3EE',
    paddingVertical: 14,
    borderRadius: 16,
    marginTop: 10,
    marginBottom: 48,
  },
  rescanBtnText: {
    color: '#5C4A38',
    fontSize: 13.5,
    fontWeight: '700',
  },
  catalogLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    borderRadius: 10,
    padding: 10,
    marginBottom: 4,
  },
  catalogLockText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#5C4A38',
    flex: 1,
  },
  readOnlyField: {
    backgroundColor: '#F0F0F0',
    borderWidth: 1,
    borderColor: '#D1C5BC',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  readOnlyText: {
    fontSize: 14,
    color: '#5C4A38',
    fontWeight: '600',
  },
});
