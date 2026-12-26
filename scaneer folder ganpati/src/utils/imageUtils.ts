import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import type { ProductCard } from '../types/card';

// Directory where all product images are permanently saved
const PRODUCT_IMAGES_DIR = `${FileSystem.documentDirectory}product_images/`;

/**
 * Ensures the product images directory exists on device storage.
 */
async function ensureImagesDirExists(): Promise<void> {
  try {
    const dirInfo = await FileSystem.getInfoAsync(PRODUCT_IMAGES_DIR);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(PRODUCT_IMAGES_DIR, { intermediates: true });
    }
  } catch (e) {
    console.warn('ensureImagesDirExists notice:', e);
  }
}

/**
 * Compresses a raw image URI (from camera/gallery) and saves it permanently
 * to device file system as a high-quality JPEG.
 */
export async function saveImageToFileSystem(uri: string): Promise<string> {
  if (!uri || typeof uri !== 'string') return '';

  // If it's already a saved permanent file path for this app, return as-is
  if (uri.startsWith(PRODUCT_IMAGES_DIR)) {
    return uri;
  }

  // If it's an HTTP/HTTPS URL (from Cloudinary / cloud sync), keep as-is
  if (uri.startsWith('http://') || uri.startsWith('https://')) {
    return uri;
  }

  try {
    await ensureImagesDirExists();

    const filename = `product_${Date.now()}_${Math.random().toString(36).substr(2, 6)}.jpg`;
    const destPath = `${PRODUCT_IMAGES_DIR}${filename}`;

    try {
      const manipResult = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 900 } }],
        {
          compress: 0.80,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      await FileSystem.copyAsync({
        from: manipResult.uri,
        to: destPath,
      });

      try {
        await FileSystem.deleteAsync(manipResult.uri, { idempotent: true });
      } catch (_delErr) {}

      return destPath;
    } catch (_manipErr) {
      await FileSystem.copyAsync({
        from: uri,
        to: destPath,
      });
      return destPath;
    }
  } catch (err) {
    console.warn('Failed to save image to file system, falling back to original URI:', err);
    return uri;
  }
}

/**
 * Deletes a product image file from permanent storage.
 */
export async function deleteImageFile(uri: string): Promise<void> {
  if (!uri || !uri.startsWith(PRODUCT_IMAGES_DIR)) return;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch (err) {
    console.warn('Failed to delete image file:', err);
  }
}

/**
 * Deletes all image files for a given product card.
 */
export async function deleteCardImages(card: ProductCard): Promise<void> {
  const allImages: string[] =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
      ? [card.imageUrl]
      : [];

  for (const imgUri of allImages) {
    await deleteImageFile(imgUri);
  }
}

/**
 * Returns the size of the product images folder in MB.
 */
export async function getProductImagesDirSizeMb(): Promise<number> {
  try {
    const dirInfo = await FileSystem.getInfoAsync(PRODUCT_IMAGES_DIR, { size: true });
    if (dirInfo.exists && 'size' in dirInfo && dirInfo.size) {
      return dirInfo.size / (1024 * 1024);
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Converts a base64 data URI (legacy) to a permanent file system path.
 */
export async function migrateLegacyBase64ToFile(base64Uri: string): Promise<string> {
  if (!base64Uri || !base64Uri.startsWith('data:')) {
    return base64Uri;
  }

  try {
    await ensureImagesDirExists();
    const filename = `migrated_${Date.now()}_${Math.random().toString(36).substr(2, 6)}.jpg`;
    const destPath = `${PRODUCT_IMAGES_DIR}${filename}`;

    const base64Data = base64Uri.split(',')[1];
    if (!base64Data) return base64Uri;

    await FileSystem.writeAsStringAsync(destPath, base64Data, {
      encoding: FileSystem.EncodingType.Base64,
    });

    return destPath;
  } catch (err) {
    console.warn('Failed to migrate legacy base64 image:', err);
    return base64Uri;
  }
}

/**
 * Migrates ALL legacy base64 images in a list of cards to file system paths.
 * Leaves http/https URLs and existing file paths untouched.
 */
export async function migrateLegacyCards(
  cards: ProductCard[]
): Promise<{ cards: ProductCard[]; migrated: number }> {
  let migrated = 0;
  const updatedCards = await Promise.all(
    cards.map(async (card) => {
      const allImages: string[] =
        card.images && card.images.length > 0
          ? card.images
          : card.imageUrl
          ? [card.imageUrl]
          : [];

      const hasLegacyBase64 = allImages.some((img) => img && img.startsWith('data:'));
      if (!hasLegacyBase64) return card;

      const newImages: string[] = [];
      for (const imgUri of allImages) {
        if (imgUri && imgUri.startsWith('data:')) {
          const newPath = await migrateLegacyBase64ToFile(imgUri);
          newImages.push(newPath);
        } else if (imgUri) {
          newImages.push(imgUri);
        }
      }

      migrated++;
      return {
        ...card,
        imageUrl: newImages[0] || card.imageUrl || '',
        images: newImages,
      };
    })
  );
  return { cards: updatedCards, migrated };
}

/**
 * Converts a file-system URI to a base64 data URI.
 */
export async function fileUriToBase64(uri: string): Promise<string> {
  if (!uri) return '';
  if (uri.startsWith('data:')) return uri;
  if (uri.startsWith('http://') || uri.startsWith('https://')) return uri;

  try {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return `data:image/jpeg;base64,${base64}`;
  } catch (_err) {
    try {
      const manip = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 800 } }],
        { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manip.base64) {
        return `data:image/jpeg;base64,${manip.base64}`;
      }
    } catch (manipErr) {
      console.warn('fileUriToBase64 fallback failed:', manipErr);
    }
    return uri;
  }
}

/**
 * Converts all images in a ProductCard to portable base64 Data URIs.
 */
export async function makeCardPortable(card: ProductCard): Promise<ProductCard> {
  const images =
    card.images && card.images.length > 0
      ? card.images
      : card.imageUrl
      ? [card.imageUrl]
      : [];

  const portableImages: string[] = [];
  for (const imgUri of images) {
    if (imgUri) {
      const b64 = await fileUriToBase64(imgUri);
      portableImages.push(b64);
    }
  }

  const primaryCover = portableImages[0] || card.imageUrl || '';

  return {
    ...card,
    imageUrl: primaryCover,
    images: portableImages,
  };
}

/**
 * Converts an array of ProductCards to portable cards with base64 Data URIs.
 */
export async function makeCardsPortable(cards: ProductCard[]): Promise<ProductCard[]> {
  if (!cards || cards.length === 0) return [];
  return Promise.all(cards.map((c) => makeCardPortable(c)));
}

/**
 * Downloads a remote image and saves it permanently to device file system.
 * Always falls back to the original remote URL so cloud images never disappear.
 */
export async function downloadAndSaveRemoteImage(url: string): Promise<string> {
  if (!url || typeof url !== 'string') return '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }

  try {
    await ensureImagesDirExists();
    const filename = `synced_${Date.now()}_${Math.random().toString(36).substr(2, 6)}.jpg`;
    const destPath = `${PRODUCT_IMAGES_DIR}${filename}`;

    const downloadPromise = FileSystem.downloadAsync(url, destPath);
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));

    const downloadRes = await Promise.race([downloadPromise, timeoutPromise]);
    if (downloadRes && 'status' in downloadRes && downloadRes.status === 200) {
      const info = await FileSystem.getInfoAsync(destPath);
      if (info.exists) {
        return destPath;
      }
    }
  } catch (_e) {
    // Fallback to original remote URL .
  }
  return url;
}

/**
 * Localizes remote images while preserving existing images if localization fails..
 */
export async function localizeImportedCards(cards: ProductCard[]): Promise<ProductCard[]> {
  if (!cards || cards.length === 0) return [];

  return Promise.all(
    cards.map(async (c) => {
      const rawImages =
        c.images && c.images.length > 0
          ? c.images
          : c.imageUrl
          ? [c.imageUrl]
          : [];

      if (rawImages.length === 0) return c;

      const localImages = await Promise.all(
        rawImages.map(async (imgUrl) => {
          if (!imgUrl) return '';
          if (imgUrl.startsWith('http://') || imgUrl.startsWith('https://')) {
            const saved = await downloadAndSaveRemoteImage(imgUrl);
            return saved || imgUrl;
          }
          return imgUrl;
        })
      );

      const finalImages = localImages.filter(Boolean);
      if (finalImages.length === 0) {
        return c;
      }

      return {
        ...c,
        imageUrl: finalImages[0] || c.imageUrl || '',
        images: finalImages,
      };
    })
  );
}

/**
 * Checks whether a product card has at least one valid image attached.
 */
export function hasCardImage(card?: ProductCard | null): boolean {
  if (!card) return false;
  if (card.images && Array.isArray(card.images)) {
    const hasValidInArray = card.images.some(
      (img) => typeof img === 'string' && img.trim().length > 0
    );
    if (hasValidInArray) return true;
  }
  if (typeof card.imageUrl === 'string' && card.imageUrl.trim().length > 0) {
    return true;
  }
  return false;
}