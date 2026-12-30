import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProductCard } from '../types/card';
import { deleteCardImages } from './imageUtils';
import { hasAllImagesOnCloud } from './serverStorage';
import { getStoredCards, saveStoredCards } from './storage';

export interface DeletedProductCard extends ProductCard {
  deletedAt: string; // ISO timestamp
}

const BASE_RECYCLE_KEY = 'ganpatis_recycle_bin';
export const RECYCLE_RETENTION_DAYS = 60;
const RECYCLE_RETENTION_MS = RECYCLE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

function getRecycleFilePath(companyId?: string): string {
  const cId = (companyId || 'ganpati-textiles').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${FileSystem.documentDirectory}recycle_bin_${cId}.json`;
}

function getRecycleStorageKey(companyId?: string): string {
  if (companyId) {
    return `${BASE_RECYCLE_KEY}_${companyId}`;
  }
  return `${BASE_RECYCLE_KEY}_ganpati-textiles`;
}

/**
 * Calculates how many days are left until permanent auto-deletion (out of 60 days).
 */
export function getDaysRemaining(deletedAt: string): number {
  try {
    const deletedTime = new Date(deletedAt).getTime();
    if (isNaN(deletedTime)) return 0;
    const elapsedMs = Date.now() - deletedTime;
    const remainingMs = RECYCLE_RETENTION_MS - elapsedMs;
    const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    return Math.max(0, Math.min(RECYCLE_RETENTION_DAYS, days));
  } catch {
    return 0;
  }
}

export async function getUnsyncedRecycleCards(
  ids: string[] | null,
  companyId?: string
): Promise<DeletedProductCard[]> {
  const binItems = await getRecycleBinCards(companyId);
  const targetItems =
    ids && ids.length > 0
      ? binItems.filter((item) => ids.includes(item.id))
      : binItems;

  return targetItems.filter((card) => !hasAllImagesOnCloud(card));
}

/**
 * Gets all cards in recycle bin.
 * Expired (>60 days) unsynced items are kept safe instead of silently deleting media.
 */
export async function getRecycleBinCards(companyId?: string): Promise<DeletedProductCard[]> {
  const cId = companyId || 'ganpati-textiles';
  const filePath = getRecycleFilePath(cId);

  let parsed: DeletedProductCard[] = [];

  try {
    const fileInfo = await FileSystem.getInfoAsync(filePath);
    if (fileInfo.exists) {
      const content = await FileSystem.readAsStringAsync(filePath);
      if (content && content.trim().length > 0) {
        parsed = JSON.parse(content);
      }
    }
  } catch (err) {
    console.warn('[RecycleBin] Error reading file:', err);
  }

  if (!parsed || parsed.length === 0) {
    try {
      const key = getRecycleStorageKey(cId);
      const raw = await AsyncStorage.getItem(key);
      if (raw) {
        parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          await FileSystem.writeAsStringAsync(filePath, JSON.stringify(parsed)).catch(() => {});
          await AsyncStorage.removeItem(key).catch(() => {});
        }
      }
    } catch {}
  }

  if (!Array.isArray(parsed)) return [];

  const now = Date.now();
  const keptCards: DeletedProductCard[] = [];
  const expiredSyncedCards: DeletedProductCard[] = [];
  let changed = false;

  for (const card of parsed) {
    const delTime = new Date(card.deletedAt).getTime();
    const isExpired = !isNaN(delTime) && now - delTime > RECYCLE_RETENTION_MS;

    if (isExpired && hasAllImagesOnCloud(card)) {
      expiredSyncedCards.push(card);
      changed = true;
    } else {
      keptCards.push(card);
    }
  }

  if (expiredSyncedCards.length > 0) {
    for (const expired of expiredSyncedCards) {
      await deleteCardImages(expired).catch(() => {});
    }
  }

  if (changed) {
    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(keptCards)).catch(() => {});
  }

  return keptCards;
}

/**
 * Silently moves product cards into the recycle bin with current deletion timestamp.
 */
export async function moveToRecycleBin(cards: ProductCard[], companyId?: string): Promise<void> {
  if (!cards || cards.length === 0) return;

  const cId = companyId || 'ganpati-textiles';
  const filePath = getRecycleFilePath(cId);

  try {
    const existing = await getRecycleBinCards(cId);
    const nowIso = new Date().toISOString();
    const newDeletedItems: DeletedProductCard[] = cards.map((c) => ({
      ...c,
      deletedAt: nowIso,
    }));

    const existingMap = new Map(existing.map((item) => [item.id, item]));
    newDeletedItems.forEach((item) => {
      existingMap.set(item.id, item);
    });

    const updated = Array.from(existingMap.values());
    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(updated));
  } catch (error) {
    console.error('[RecycleBin] Failed to move cards to recycle bin:', error);
  }
}

/**
 * Restores specified product cards from the recycle bin back into active inventory.
 */
export async function restoreFromRecycleBin(
  ids: string[],
  companyId?: string
): Promise<{ restoredCards: ProductCard[]; remainingBin: DeletedProductCard[] }> {
  const cId = companyId || 'ganpati-textiles';
  const filePath = getRecycleFilePath(cId);

  try {
    const binItems = await getRecycleBinCards(cId);
    const idSet = new Set(ids);

    const toRestore = binItems.filter((item) => idSet.has(item.id));
    const remainingBin = binItems.filter((item) => !idSet.has(item.id));

    if (toRestore.length > 0) {
      const activeCards = await getStoredCards(cId);
      const activeMap = new Map(activeCards.map((c) => [c.id, c]));

      toRestore.forEach((c) => {
        const { deletedAt, ...activeItem } = c;
        activeMap.set(activeItem.id, activeItem);
      });

      const updatedActive = Array.from(activeMap.values());
      await saveStoredCards(updatedActive, cId);

      await FileSystem.writeAsStringAsync(filePath, JSON.stringify(remainingBin));

      return {
        restoredCards: toRestore,
        remainingBin,
      };
    }

    return { restoredCards: [], remainingBin: binItems };
  } catch (error) {
    console.error('[RecycleBin] Failed to restore cards from recycle bin:', error);
    return { restoredCards: [], remainingBin: [] };
  }
}

/**
 * Permanently deletes specified product cards and their images from device.
 * Blocks deletion if any card still has unsynced media unless `force = true`.
 */
export async function permanentlyDeleteFromRecycleBin(
  ids: string[],
  companyId?: string,
  force = false
): Promise<DeletedProductCard[]> {
  const cId = companyId || 'ganpati-textiles';
  const filePath = getRecycleFilePath(cId);

  if (!force) {
    const unsynced = await getUnsyncedRecycleCards(ids, cId);
    if (unsynced.length > 0) {
      throw new Error(
        `UNSYNCED_MEDIA:${unsynced.length} item(s) ki photo abhi cloud par sync nahi hui. Pehle Sync to Cloud karo.`
      );
    }
  }

  try {
    const binItems = await getRecycleBinCards(cId);
    const idSet = new Set(ids);

    const toDelete = binItems.filter((item) => idSet.has(item.id));
    const remaining = binItems.filter((item) => !idSet.has(item.id));

    for (const card of toDelete) {
      await deleteCardImages(card).catch(() => {});
    }

    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(remaining));
    const key = getRecycleStorageKey(cId);
    await AsyncStorage.removeItem(key).catch(() => {});
    return remaining;
  } catch (error: any) {
    if (error?.message?.startsWith('UNSYNCED_MEDIA:')) {
      throw error;
    }
    console.error('[RecycleBin] Failed to permanently delete from recycle bin:', error);
    return [];
  }
}

/**
 * Empties all items in the recycle bin and purges their images permanently.
 * Blocks emptying if any card still has unsynced media unless `force = true`.
 */
export async function emptyRecycleBin(
  companyId?: string,
  force = false
): Promise<void> {
  const cId = companyId || 'ganpati-textiles';
  const filePath = getRecycleFilePath(cId);

  if (!force) {
    const unsynced = await getUnsyncedRecycleCards(null, cId);
    if (unsynced.length > 0) {
      throw new Error(
        `UNSYNCED_MEDIA:${unsynced.length} item(s) ki photo abhi cloud par sync nahi hui. Pehle Sync to Cloud karo.`
      );
    }
  }

  try {
    const binItems = await getRecycleBinCards(cId);

    for (const card of binItems) {
      await deleteCardImages(card).catch(() => {});
    }

    await FileSystem.writeAsStringAsync(filePath, JSON.stringify([]));
    const key = getRecycleStorageKey(cId);
    await AsyncStorage.removeItem(key).catch(() => {});
  } catch (error: any) {
    if (error?.message?.startsWith('UNSYNCED_MEDIA:')) {
      throw error;
    }
    console.error('[RecycleBin] Failed to empty recycle bin:', error);
  }
}
