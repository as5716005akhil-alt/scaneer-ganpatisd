import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import type { ProductCard } from '../types/card';
import { hasCardImage } from './imageUtils';
import { getStoredCards, saveStoredCards } from './storage';

export const FIREBASE_RTDB_URL =
  'https://ganpati-s-vendors-default-rtdb.asia-southeast1.firebasedatabase.app';

export const CLOUDINARY_CLOUD_NAME = 'sbbkjdtf';
export const CLOUDINARY_UPLOAD_PRESET = 'ganpati_unsigned';

export type BrandedProductCard = ProductCard & {
  companyId?: string;
};

export interface ServerSettings {
  serverAddress: string;
  exportPath: string;
  importPath: string;
  username?: string;
  password?: string;
}

export interface DiscoveredServer {
  serverAddress: string;
  authRequired: boolean;
  serverName: string;
  isCurrent: boolean;
}

export interface IncrementalExportState {
  lastExportedAt: string;
  exportedCardIds: string[];
}

export interface SyncProgressInfo {
  done: number;
  total: number;
  failedCards: number;
}

function isCloudImageUrl(img: unknown): boolean {
  return (
    typeof img === 'string' &&
    (img.startsWith('http://') || img.startsWith('https://'))
  );
}

export function hasAllImagesOnCloud(card: ProductCard): boolean {
  const imgs =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
      ? [card.imageUrl]
      : [];
  if (imgs.length === 0) return true;
  return imgs.every(isCloudImageUrl);
}

function sanitizeCompanyId(companyId?: string): string {
  return (companyId || 'ganpati-textiles').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function attachBrandToCards(
  cards: ProductCard[],
  companyId: string
): BrandedProductCard[] {
  const cId = sanitizeCompanyId(companyId);
  return cards.map((card) => ({
    ...card,
    companyId: cId,
  }));
}

function filterCardsForBrand(
  cards: ProductCard[],
  companyId: string
): BrandedProductCard[] {
  const cId = sanitizeCompanyId(companyId);
  return (cards as BrandedProductCard[]).filter((card) => {
    if (!card || typeof card !== 'object') return false;
    const cardBrand = card.companyId;
    if (!cardBrand) return true;
    return sanitizeCompanyId(cardBrand) === cId;
  });
}

export function getDefaultServerSettings(companyId?: string): ServerSettings {
  const companySlug = sanitizeCompanyId(companyId);
  return {
    serverAddress: FIREBASE_RTDB_URL,
    exportPath: `/ganpati_inventory/${companySlug}.json`,
    importPath: `/ganpati_inventory/${companySlug}.json`,
    username: '',
    password: '',
  };
}

export function isServerConfigured(_settings: ServerSettings): boolean {
  return Boolean(FIREBASE_RTDB_URL);
}

function getSettingsKey(companyId?: string): string {
  const cId = sanitizeCompanyId(companyId);
  return `ganpatis_server_settings_${cId}`;
}

export async function getServerSettings(companyId?: string): Promise<ServerSettings> {
  try {
    const key = getSettingsKey(companyId);
    const raw = await AsyncStorage.getItem(key);
    const defaults = getDefaultServerSettings(companyId);
    if (!raw) return defaults;
    return {
      ...defaults,
      ...JSON.parse(raw),
      serverAddress: FIREBASE_RTDB_URL,
    };
  } catch {
    return getDefaultServerSettings(companyId);
  }
}

export function sanitizeServerAddress(rawAddress?: string): string {
  const clean = (rawAddress || FIREBASE_RTDB_URL).trim().replace(/\/+$/, '');
  return clean || FIREBASE_RTDB_URL;
}

export async function saveServerSettings(
  settings: ServerSettings,
  companyId?: string
): Promise<void> {
  try {
    const key = getSettingsKey(companyId);
    await AsyncStorage.setItem(
      key,
      JSON.stringify({
        ...settings,
        serverAddress: FIREBASE_RTDB_URL,
      })
    );
  } catch (error) {
    console.error('Failed to save cloud settings:', error);
  }
}

function getIncrementalKey(companyId?: string): string {
  const cId = sanitizeCompanyId(companyId);
  return `ganpatis_incremental_export_${cId}`;
}

export async function getIncrementalExportState(
  companyId?: string
): Promise<IncrementalExportState | null> {
  try {
    const raw = await AsyncStorage.getItem(getIncrementalKey(companyId));
    if (!raw) return null;
    return JSON.parse(raw) as IncrementalExportState;
  } catch {
    return null;
  }
}

export async function saveIncrementalExportState(
  exportedCardIds: string[],
  companyId?: string
): Promise<void> {
  try {
    const state: IncrementalExportState = {
      lastExportedAt: new Date().toISOString(),
      exportedCardIds,
    };
    await AsyncStorage.setItem(getIncrementalKey(companyId), JSON.stringify(state));
  } catch (error) {
    console.error('Failed to save incremental export state:', error);
  }
}

export function partitionCardsForExport(
  cards: ProductCard[],
  _exportedIds: Set<string>
): { newCards: ProductCard[]; alreadyExported: ProductCard[] } {
  const newCards: ProductCard[] = [];
  const alreadyExported: ProductCard[] = [];

  for (const card of cards) {
    if (hasAllImagesOnCloud(card)) {
      alreadyExported.push(card);
    } else {
      newCards.push(card);
    }
  }

  return { newCards, alreadyExported };
}

export function getAuthHeaders(_settings?: ServerSettings): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

export async function uploadSingleImageToCloudinary(
  uri: string,
  companySlug: string
): Promise<string> {
  if (!uri || typeof uri !== 'string') return '';
  if (isCloudImageUrl(uri)) {
    return uri;
  }

  let base64Data = '';
  if (uri.startsWith('data:image')) {
    base64Data = uri.split(',')[1] || '';
  } else {
    base64Data = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  const formData = new FormData();
  formData.append('file', `data:image/jpeg;base64,${base64Data}`);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', `ganpati_inventory/${companySlug}`);

  const uploadEndpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
  const res = await fetch(uploadEndpoint, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${errText}`);
  }

  const json = await res.json().catch(() => ({}));
  const secureUrl = json.secure_url || json.url || '';
  if (!secureUrl) {
    throw new Error('Cloudinary did not return secure_url');
  }
  return secureUrl;
}

async function uploadCardImagesToCloud(
  card: ProductCard,
  companySlug: string
): Promise<BrandedProductCard> {
  const rawImages =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
      ? [card.imageUrl]
      : [];

  const cloudUrls: string[] = [];
  let hadFailure = false;

  for (const img of rawImages) {
    if (!img) continue;
    try {
      const uploadedUrl = await uploadSingleImageToCloudinary(img, companySlug);
      if (uploadedUrl) cloudUrls.push(uploadedUrl);
    } catch {
      hadFailure = true;
      cloudUrls.push(img); // Keep local/original URI if upload failed
    }
  }

  if (hadFailure && cloudUrls.every((u) => !isCloudImageUrl(u))) {
    throw new Error(`Failed to upload photos for card ${card.id}`);
  }

  const firstCloud = cloudUrls.find(isCloudImageUrl) || cloudUrls[0] || '';
  return {
    ...card,
    companyId: companySlug,
    imageUrl: firstCloud,
    images: cloudUrls,
  };
}

export async function uploadCardsInBatches(
  cards: ProductCard[],
  companySlug: string,
  concurrency = 3,
  onProgress?: (info: SyncProgressInfo) => void
): Promise<{ uploaded: BrandedProductCard[]; failedIds: string[] }> {
  const uploaded: BrandedProductCard[] = [];
  const failedIds: string[] = [];
  let done = 0;

  for (let i = 0; i < cards.length; i += concurrency) {
    const chunk = cards.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      chunk.map((card) => uploadCardImagesToCloud(card, companySlug))
    );

    results.forEach((res, idx) => {
      const original = chunk[idx];
      done += 1;

      if (res.status === 'fulfilled') {
        const syncedCard = res.value;
        uploaded.push(syncedCard);
        if (!hasAllImagesOnCloud(syncedCard)) {
          failedIds.push(original.id);
        }
      } else {
        failedIds.push(original.id);
        uploaded.push({
          ...original,
          companyId: companySlug,
        });
      }
    });

    onProgress?.({
      done,
      total: cards.length,
      failedCards: failedIds.length,
    });
  }

  return { uploaded, failedIds };
}

export async function syncLocalStorageToCloud(params?: {
  localStorageKey?: string;
  companyId?: string;
  onProgress?: (info: SyncProgressInfo) => void;
}): Promise<{
  success: boolean;
  syncedCount: number;
  failedCount?: number;
  message: string;
}> {
  try {
    const cId = sanitizeCompanyId(params?.companyId);

    let localCards: BrandedProductCard[] = filterCardsForBrand(
      await getStoredCards(cId),
      cId
    );
    let matchedAsyncKey = '';

    if (!localCards.length) {
      const candidateKeys = [
        params?.localStorageKey,
        `ganpatis_cards_${cId}`,
        `ganpatis_product_cards_${cId}`,
      ].filter((k): k is string => Boolean(k));

      for (const key of candidateKeys) {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.cards)
          ? parsed.cards
          : [];
        const filteredList = filterCardsForBrand(list, cId);
        if (filteredList.length > 0) {
          matchedAsyncKey = key;
          localCards = filteredList;
          break;
        }
      }
    }

    if (!localCards.length) {
      return {
        success: false,
        syncedCount: 0,
        failedCount: 0,
        message: `No saved items found in local storage for ${cId}.`,
      };
    }

    const { uploaded: cloudCards, failedIds } = await uploadCardsInBatches(
      localCards,
      cId,
      3,
      params?.onProgress
    );

    const taggedCards = attachBrandToCards(cloudCards, cId);
    await saveStoredCards(taggedCards, cId);

    if (matchedAsyncKey) {
      await AsyncStorage.setItem(matchedAsyncKey, JSON.stringify(taggedCards)).catch(
        () => {}
      );
    }

    const rtdbUrl = `${FIREBASE_RTDB_URL}/ganpati_inventory/${cId}.json`;
    const res = await fetch(rtdbUrl, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
        companyId: cId,
        totalItems: taggedCards.length,
        cards: taggedCards,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        success: false,
        syncedCount: 0,
        failedCount: failedIds.length,
        message: `Firebase sync failed (${res.status}): ${errText}`,
      };
    }

    const failedSet = new Set(failedIds);
    const syncedCards = taggedCards.filter((c) => !failedSet.has(c.id));
    if (syncedCards.length > 0) {
      const prev = await getIncrementalExportState(cId);
      const mergedIds = Array.from(
        new Set([...(prev?.exportedCardIds ?? []), ...syncedCards.map((c) => c.id)])
      );
      await saveIncrementalExportState(mergedIds, cId);
    }

    const syncedCount = taggedCards.length - failedIds.length;
    return {
      success: failedIds.length === 0,
      syncedCount,
      failedCount: failedIds.length,
      message:
        failedIds.length === 0
          ? `${taggedCards.length} item(s) synced to cloud for ${cId}.`
          : `Synced ${syncedCount}/${taggedCards.length} item(s). ${failedIds.length} photo upload(s) failed — local backup safe hai.`,
    };
  } catch (err: any) {
    return {
      success: false,
      syncedCount: 0,
      message: err?.message || 'Error occurred during cloud sync.',
    };
  }
}

export async function autoDetectLocalServer(companyId?: string): Promise<{
  success: boolean;
  message: string;
  servers?: DiscoveredServer[];
}> {
  const status = await testServerConnection(undefined, companyId);
  return {
    success: status.success,
    message: status.message,
    servers: status.success
      ? [
          {
            serverAddress: FIREBASE_RTDB_URL,
            authRequired: false,
            serverName: 'Firebase Realtime Database (Cloud)',
            isCurrent: true,
          },
        ]
      : [],
  };
}

export async function testServerConnection(
  _settings?: ServerSettings,
  companyId?: string
): Promise<{ success: boolean; message: string; authRequired?: boolean }> {
  try {
    const cId = sanitizeCompanyId(companyId);
    const probeUrl = `${FIREBASE_RTDB_URL}/ganpati_inventory/${cId}.json?shallow=true`;
    const res = await fetch(probeUrl, { method: 'GET' });
    if (!res.ok) {
      return {
        success: false,
        message: `Firebase RTDB check failed (${res.status}).`,
      };
    }
    return {
      success: true,
      message: `Connected to Firebase Cloud (${FIREBASE_RTDB_URL})`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Could not reach Firebase Realtime Database.',
    };
  }
}

export async function exportCardsToServer(
  cards: ProductCard[],
  companyId?: string,
  onProgress?: (info: SyncProgressInfo) => void
): Promise<{
  success: boolean;
  message: string;
  count?: number;
  failedCount?: number;
  authRequired?: boolean;
  dateFolder?: string;
  updatedCards?: ProductCard[];
}> {
  const cId = sanitizeCompanyId(companyId);
  const brandCards = filterCardsForBrand(cards || [], cId);

  if (!brandCards.length) {
    return {
      success: false,
      message: 'No product cards available to sync for this brand.',
    };
  }

  const cardsWithPhotos = brandCards.filter(hasCardImage);
  if (cardsWithPhotos.length === 0) {
    return {
      success: false,
      message: `None of your ${brandCards.length} product(s) have photos attached.`,
    };
  }

  try {
    const incrementalState = await getIncrementalExportState(cId);
    const exportedIds = new Set<string>(incrementalState?.exportedCardIds ?? []);

    const { newCards, alreadyExported } = partitionCardsForExport(
      cardsWithPhotos,
      exportedIds
    );

    const { uploaded: uploadedNewCards, failedIds } = await uploadCardsInBatches(
      newCards,
      cId,
      3,
      onProgress
    );

    const finalCards: BrandedProductCard[] = attachBrandToCards(
      [...uploadedNewCards, ...alreadyExported],
      cId
    );
    await saveStoredCards(finalCards, cId);

    const rtdbUrl = `${FIREBASE_RTDB_URL}/ganpati_inventory/${cId}.json`;

    const response = await fetch(rtdbUrl, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
        companyId: cId,
        totalItems: finalCards.length,
        cards: finalCards,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        success: false,
        message: `Firebase sync failed (${response.status}): ${errorText || response.statusText}`,
      };
    }

    const failedSet = new Set(failedIds);
    const newlySyncedIds = uploadedNewCards
      .filter((c) => !failedSet.has(c.id))
      .map((c) => c.id);
    const allExportedIds = Array.from(
      new Set([...exportedIds, ...alreadyExported.map((c) => c.id), ...newlySyncedIds])
    );
    await saveIncrementalExportState(allExportedIds, cId);

    return {
      success: failedIds.length === 0,
      message:
        failedIds.length === 0
          ? `${finalCards.length} product(s) and Cloudinary photos synced to Firebase for ${cId}.`
          : `Synced ${finalCards.length - failedIds.length}/${finalCards.length} product(s). ${failedIds.length} failed — local backup safe hai.`,
      count: finalCards.length - failedIds.length,
      failedCount: failedIds.length,
      dateFolder: new Date().toISOString().split('T')[0],
      updatedCards: finalCards,
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Cloud Sync Error: ${error?.message || 'Could not sync to cloud.'}`,
    };
  }
}

export function normalizeCardImageUrls(
  cards: ProductCard[],
  _activeBaseUri?: string
): ProductCard[] {
  if (!cards || cards.length === 0) return [];
  return cards.map((c) => {
    const rawImages =
      c.images && c.images.length > 0 ? c.images : c.imageUrl ? [c.imageUrl] : [];
    const cleanedImages = rawImages.filter(
      (img) => typeof img === 'string' && img.trim().length > 0
    );
    return {
      ...c,
      imageUrl: cleanedImages[0] || '',
      images: cleanedImages,
    };
  });
}

export async function importCardsFromServer(companyId?: string): Promise<{
  success: boolean;
  message: string;
  cards?: ProductCard[];
  authRequired?: boolean;
}> {
  try {
    const cId = sanitizeCompanyId(companyId);
    const rtdbUrl = `${FIREBASE_RTDB_URL}/ganpati_inventory/${cId}.json`;

    const response = await fetch(rtdbUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        success: false,
        message: `Failed to fetch from Firebase (${response.status}): ${errText}`,
      };
    }

    const data = await response.json().catch(() => null);
    let importedCards: ProductCard[] = [];

    if (!data) {
      importedCards = [];
    } else if (Array.isArray(data)) {
      importedCards = data;
    } else if (data && Array.isArray(data.cards)) {
      importedCards = data.cards;
    } else if (data && typeof data === 'object') {
      const objValues = Object.values(data);
      importedCards = objValues.filter(
        (item): item is ProductCard =>
          Boolean(item && typeof item === 'object' && 'id' in item)
      );
    }

    const filtered = attachBrandToCards(
      filterCardsForBrand(normalizeCardImageUrls(importedCards), cId),
      cId
    );

    if (filtered.length > 0) {
      await saveStoredCards(filtered, cId);
    }

    return {
      success: true,
      message: `Loaded ${filtered.length} product card(s) from Firebase Cloud for ${cId}.`,
      cards: filtered,
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Cloud Import Error: ${error?.message || 'Failed to read from Firebase.'}`,
    };
  }
}

export async function deleteCardsFromCloud(
  remainingCards: ProductCard[],
  companyId?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const cId = sanitizeCompanyId(companyId);
    const cleaned = attachBrandToCards(
      filterCardsForBrand(normalizeCardImageUrls(remainingCards || []), cId),
      cId
    );

    const rtdbUrl = `${FIREBASE_RTDB_URL}/ganpati_inventory/${cId}.json`;
    const res = await fetch(rtdbUrl, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
        companyId: cId,
        totalItems: cleaned.length,
        cards: cleaned,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        success: false,
        message: `Firebase delete sync failed (${res.status}): ${errText}`,
      };
    }

    return {
      success: true,
      message: `Cloud inventory updated (${cleaned.length} item(s) remaining).`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Failed to sync deletion to Firebase.',
    };
  }
}

export interface CatalogStatus {
  available: boolean;
  filename?: string;
  rowCount?: number;
  lastModified?: string;
  message?: string;
}

export async function getCatalogStatus(companyId?: string): Promise<CatalogStatus> {
  try {
    const cId = sanitizeCompanyId(companyId);
    const url = `${FIREBASE_RTDB_URL}/master_catalog/${cId}.json`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { available: false, message: 'Master catalogue not found on cloud.' };
    }
    const data = await res.json().catch(() => null);
    if (!data) {
      return { available: false, message: 'Master catalogue is empty.' };
    }

    const rows = Array.isArray(data.products)
      ? data.products
      : Array.isArray(data)
      ? data
      : [];
    return {
      available: rows.length > 0,
      filename: data.filename || `${cId}_master_catalog.json`,
      rowCount: rows.length,
      lastModified: data.updatedAt,
    };
  } catch {
    return { available: false, message: 'Could not reach Firebase catalogue.' };
  }
}

export async function importCatalogFromServer(companyId?: string): Promise<{
  success: boolean;
  message: string;
  cards?: ProductCard[];
  authRequired?: boolean;
}> {
  try {
    const cId = sanitizeCompanyId(companyId);
    const url = `${FIREBASE_RTDB_URL}/master_catalog/${cId}.json`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return { success: false, message: `Catalogue fetch failed (${res.status}).` };
    }

    const data = await res.json().catch(() => null);
    let rawRows: any[] = [];
    if (Array.isArray(data)) rawRows = data;
    else if (data && Array.isArray(data.products)) rawRows = data.products;
    else if (data && Array.isArray(data.cards)) rawRows = data.cards;

    if (!rawRows.length) {
      return {
        success: false,
        message: 'No rows found in Firebase master catalogue.',
      };
    }

    const catalogCards: BrandedProductCard[] = rawRows.map((row: any, idx: number) => {
      const pType = String(
        row.productType || row.category || row.garmentType || 'Saree'
      ).trim();
      const sStatus = String(
        row.stitchStatus || (pType === 'Saree' ? 'UNSTITCHED' : 'READYMADE')
      ).trim();
      return {
        id: `catalog_${cId}_${row.barcode || row.articleNumber || 'item'}_${idx}_${Date.now()}`,
        title: row.designNo || row.designNumber || row.barcode || `Product ${idx + 1}`,
        price: String(row.price || '0.00'),
        currency: '₹',
        barcode: String(row.barcode || row.articleNumber || ''),
        vendorNumber: String(row.vendorNumber || row.vendorName || ''),
        designNo: String(row.designNo || row.designNumber || ''),
        color: String(row.color || row.colour || ''),
        size: String(row.size || ''),
        productType: pType,
        stitchStatus: sStatus,
        category: pType,
        cardType: 'type2',
        imageUrl: '',
        images: [],
        scannedAt: new Date().toISOString(),
        isFromCatalog: true,
        companyId: cId,
      };
    });

    return {
      success: true,
      message: `Loaded ${catalogCards.length} products from Firebase master catalogue.`,
      cards: catalogCards,
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Catalogue Cloud Error: ${error?.message || 'Failed to load catalogue.'}`,
    };
  }
}
