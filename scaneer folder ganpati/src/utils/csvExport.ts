import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { ProductCard } from '../types/card';
import { makeCardsPortable, hasCardImage } from './imageUtils';

function escapeCsvField(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '""';
  const str = String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export async function generateCsvContentAsync(cards: ProductCard[], includePrice: boolean = true): Promise<string> {
  const cardsWithPhotos = (cards || []).filter(hasCardImage);
  const portableCards = await makeCardsPortable(cardsWithPhotos);

  const headers = [
    'CARD TYPE',
    'ITEM NO / BARCODE',
    'DESIGN NAME',
    'SERIAL NO',
    'DESIGN NO',
    'COLOUR',
    'SIZE',
    ...(includePrice ? ['SALE PRICE'] : []),
    'VENDOR',
    'SLASH SKU',
    'CATEGORY',
    'IMAGE 1',
    'IMAGE 2',
    'IMAGE 3',
    'IMAGE 4'
  ];

  const rows = portableCards.map((card) => {
    const images = card.images && card.images.length > 0
      ? card.images
      : (card.imageUrl ? [card.imageUrl] : []);

    const fields = [
      escapeCsvField(card.cardType === 'type2' ? 'Card Type 2 (QR)' : 'Card Type 1 (Barcode)'),
      escapeCsvField(card.barcode),
      escapeCsvField(card.title),
      escapeCsvField(card.serialNo || ''),
      escapeCsvField(card.designNo || ''),
      escapeCsvField(card.color || ''),
      escapeCsvField(card.size || ''),
      ...(includePrice ? [escapeCsvField(card.price)] : []),
      escapeCsvField(card.vendorNumber || ''),
      escapeCsvField(card.itemCode2 || card.itemCode1 || ''),
      escapeCsvField(card.category || ''),
      escapeCsvField(images[0] || ''),
      escapeCsvField(images[1] || ''),
      escapeCsvField(images[2] || ''),
      escapeCsvField(images[3] || ''),
    ];

    return fields.join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function generateCsvContent(cards: ProductCard[], includePrice: boolean = true): string {
  const cardsWithPhotos = (cards || []).filter(hasCardImage);

  const headers = [
    'CARD TYPE',
    'ITEM NO / BARCODE',
    'DESIGN NAME',
    'SERIAL NO',
    'DESIGN NO',
    'COLOUR',
    'SIZE',
    ...(includePrice ? ['SALE PRICE'] : []),
    'VENDOR',
    'SLASH SKU',
    'CATEGORY',
    'IMAGE 1',
    'IMAGE 2',
    'IMAGE 3',
    'IMAGE 4'
  ];

  const rows = cardsWithPhotos.map((card) => {
    const images = card.images && card.images.length > 0
      ? card.images
      : (card.imageUrl ? [card.imageUrl] : []);

    const fields = [
      escapeCsvField(card.cardType === 'type2' ? 'Card Type 2 (QR)' : 'Card Type 1 (Barcode)'),
      escapeCsvField(card.barcode),
      escapeCsvField(card.title),
      escapeCsvField(card.serialNo || ''),
      escapeCsvField(card.designNo || ''),
      escapeCsvField(card.color || ''),
      escapeCsvField(card.size || ''),
      ...(includePrice ? [escapeCsvField(card.price)] : []),
      escapeCsvField(card.vendorNumber || ''),
      escapeCsvField(card.itemCode2 || card.itemCode1 || ''),
      escapeCsvField(card.category || ''),
      escapeCsvField(images[0] || ''),
      escapeCsvField(images[1] || ''),
      escapeCsvField(images[2] || ''),
      escapeCsvField(images[3] || ''),
    ];

    return fields.join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Saves CSV file directly into user's phone local storage (Downloads/Documents folder)
 * using Android SAF or native iOS file picker.
 * Only exports products that have at least one photo.
 */
export async function saveCsvToPhoneStorage(cards: ProductCard[], includePrice: boolean = true, filenamePrefix = 'ganpatis_inventory'): Promise<{ success: boolean; message: string }> {
  if (!cards || cards.length === 0) {
    return { success: false, message: 'No product cards to export.' };
  }

  const cardsWithPhotos = cards.filter(hasCardImage);
  if (cardsWithPhotos.length === 0) {
    return {
      success: false,
      message: `None of your ${cards.length} product(s) have photos attached. Only products with photos can be exported to CSV.`,
    };
  }

  try {
    const csvContent = await generateCsvContentAsync(cardsWithPhotos, includePrice);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `${filenamePrefix}_${includePrice ? 'with_price' : 'no_price'}_${dateStr}.csv`;

    // 1. Android Storage Access Framework (SAF) - lets user pick Downloads/Documents folder directly
    if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
      try {
        const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (permissions.granted) {
          const directoryUri = permissions.directoryUri;
          const newFileUri = await FileSystem.StorageAccessFramework.createFileAsync(
            directoryUri,
            filename,
            'text/csv'
          );
          await FileSystem.writeAsStringAsync(newFileUri, csvContent, {
            encoding: FileSystem.EncodingType.UTF8,
          });
          return {
            success: true,
            message: `CSV (${cardsWithPhotos.length} products with photos) downloaded successfully into selected folder!`
          };
        }
      } catch (safErr) {
        console.warn('Android SAF permission fallback:', safErr);
      }
    }

    // 2. Fallback for iOS or standard sharing: Save file and launch native "Save to Files / Downloads" sheet
    const fileUri = `${FileSystem.documentDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, csvContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Save CSV to Phone Storage',
        UTI: 'public.comma-separated-values-text',
      });
      return {
        success: true,
        message: `CSV (${cardsWithPhotos.length} products with photos) prepared! Select "Save to Files" or your phone folder.`
      };
    }

    return {
      success: true,
      message: `CSV saved to ${fileUri}`
    };
  } catch (error: any) {
    console.error('Error saving CSV to phone:', error);
    return { success: false, message: error?.message || 'Could not save CSV to phone storage.' };
  }
}

export async function shareCsvFile(cards: ProductCard[], includePrice: boolean = true, filenamePrefix = 'ganpatis_cards'): Promise<boolean> {
  if (!cards || cards.length === 0) return false;

  const cardsWithPhotos = cards.filter(hasCardImage);
  if (cardsWithPhotos.length === 0) return false;

  try {
    const csvContent = await generateCsvContentAsync(cardsWithPhotos, includePrice);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `${filenamePrefix}_${includePrice ? 'with_price' : 'no_price'}_${dateStr}.csv`;
    const fileUri = `${FileSystem.documentDirectory}${filename}`;

    await FileSystem.writeAsStringAsync(fileUri, csvContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: `Share CSV (${includePrice ? 'With Price' : 'Without Price'})`,
        UTI: 'public.comma-separated-values-text',
      });
      return true;
    }
    return false;
  } catch (error) {
    console.error('Error sharing CSV file:', error);
    return false;
  }
}

