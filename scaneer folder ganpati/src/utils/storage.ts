import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProductCard } from '../types/card';
import { deleteCardImages } from './imageUtils';

const BASE_STORAGE_KEY = 'ganpatis_product_cards';

function sanitizeCompany(companyId?: string): string {
  return (companyId || 'ganpati-textiles').replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function getCardsFilePath(companyId?: string): string {
  const cId = sanitizeCompany(companyId);
  return `${FileSystem.documentDirectory}inventory_cards_${cId}.json`;
}

function getStorageKey(companyId?: string): string {
  const cId = sanitizeCompany(companyId);
  return `${BASE_STORAGE_KEY}_${cId}`;
}

export const INITIAL_SAMPLE_CARDS: ProductCard[] = [];

const memoryCache = new Map<string, ProductCard[]>();

export async function getStoredCards(companyId?: string): Promise<ProductCard[]> {
  const cId = sanitizeCompany(companyId);
  if (memoryCache.has(cId)) {
    return memoryCache.get(cId)!;
  }

  const filePath = getCardsFilePath(cId);

  try {
    const fileInfo = await FileSystem.getInfoAsync(filePath);
    if (fileInfo.exists) {
      const content = await FileSystem.readAsStringAsync(filePath);
      if (content && content.trim().length > 0) {
        const parsed = JSON.parse(content);
        const cards = Array.isArray(parsed) ? parsed : [];
        memoryCache.set(cId, cards);
        return cards;
      }
    }
  } catch (err) {
    console.warn('[Storage] Error reading cards file:', err);
  }

  try {
    const key = getStorageKey(cId);
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      const cards = Array.isArray(parsed) ? parsed : [];
      if (cards.length > 0) {
        await FileSystem.writeAsStringAsync(filePath, JSON.stringify(cards));
        await AsyncStorage.removeItem(key).catch(() => {});
      }
      memoryCache.set(cId, cards);
      return cards;
    }
  } catch (error) {
    console.warn('[Storage] AsyncStorage fallback failed or empty:', error);
  }

  memoryCache.set(cId, []);
  return [];
}

export async function saveStoredCards(cards: ProductCard[], companyId?: string): Promise<void> {
  const cId = sanitizeCompany(companyId);
  memoryCache.set(cId, cards);
  const filePath = getCardsFilePath(cId);

  try {
    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(cards));
  } catch (error) {
    console.error('[Storage] Failed to save cards to file system:', error);
  }
}

export async function addCardToStorage(card: ProductCard, companyId?: string): Promise<ProductCard[]> {
  const current = await getStoredCards(companyId);
  const updated = [card, ...current];
  await saveStoredCards(updated, companyId);
  return updated;
}

export async function deleteCardFromStorage(id: string, companyId?: string): Promise<ProductCard[]> {
  const current = await getStoredCards(companyId);
  const cardToDelete = current.find((item) => item.id === id);

  if (cardToDelete) {
    try {
      const { moveToRecycleBin } = await import('./recycleBin');
      await moveToRecycleBin([cardToDelete], companyId);
    } catch (e) {
      console.warn('[Storage] Failed to move card to recycle bin:', e);
    }
  }

  const updated = current.filter((item) => item.id !== id);
  await saveStoredCards(updated, companyId);
  return updated;
}

export async function deleteMultipleCardsFromStorage(ids: string[], companyId?: string): Promise<ProductCard[]> {
  const current = await getStoredCards(companyId);
  const idSet = new Set(ids);
  const cardsToDelete = current.filter((item) => idSet.has(item.id));

  if (cardsToDelete.length > 0) {
    try {
      const { moveToRecycleBin } = await import('./recycleBin');
      await moveToRecycleBin(cardsToDelete, companyId);
    } catch (e) {
      console.warn('[Storage] Failed to move cards to recycle bin:', e);
    }
  }

  const updated = current.filter((item) => !idSet.has(item.id));
  await saveStoredCards(updated, companyId);
  return updated;
}

export async function clearAllStoredCards(companyId?: string): Promise<ProductCard[]> {
  const current = await getStoredCards(companyId);

  for (const card of current) {
    const allImages: string[] =
      card.images && card.images.length > 0
        ? card.images
        : card.imageUrl
        ? [card.imageUrl]
        : [];

    const hasLocalImages = allImages.some(
      (img) => img && (img.startsWith('file://') || img.startsWith('/data/'))
    );
    if (hasLocalImages) {
      await deleteCardImages(card).catch(() => {});
    }
  }

  await saveStoredCards([], companyId);
  return [];
}