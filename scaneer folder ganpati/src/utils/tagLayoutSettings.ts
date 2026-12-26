import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CardLayoutType } from '../types/card';

const TAG_LAYOUT_KEY_V1 = 'ganpati_tag_layout_v1';
const TAG_LAYOUT_KEY_TYPE1 = 'ganpati_tag_layout_type1';
const TAG_LAYOUT_KEY_TYPE2 = 'ganpati_tag_layout_type2';
const ACTIVE_CARD_TYPE_KEY = 'ganpati_active_card_type';

/**
 * A bounding box zone expressed as fractions of the image (0.0 to 1.0).
 */
export interface FieldZone {
  x: number;       // Left edge (0.0 = far left, 1.0 = far right)
  y: number;       // Top edge  (0.0 = top, 1.0 = bottom)
  width: number;   // Width fraction
  height: number;  // Height fraction
}

export type ZoneFieldKey =
  | 'price'
  | 'artNo'
  | 'category'
  | 'itemCode1'
  | 'itemCode2'
  | 'serialNo'
  | 'designNo'
  | 'color'
  | 'qrCode';

export interface TagLayout {
  imageAspectRatio: number; // width / height of the training photo
  cardType?: CardLayoutType;
  zones: {
    price?: FieldZone;
    artNo?: FieldZone;
    category?: FieldZone;
    itemCode1?: FieldZone;
    itemCode2?: FieldZone;
    serialNo?: FieldZone;
    designNo?: FieldZone;
    color?: FieldZone;
    qrCode?: FieldZone;
  };
  trainedAt: string;
}

/** Default zones for Card Type 1 (Classic Barcode Sticker) */
export const DEFAULT_ZONES_TYPE1: TagLayout['zones'] = {
  price:     { x: 0.45, y: 0.05, width: 0.50, height: 0.15 },
  artNo:     { x: 0.02, y: 0.22, width: 0.55, height: 0.16 },
  category:  { x: 0.55, y: 0.22, width: 0.42, height: 0.16 },
  itemCode1: { x: 0.02, y: 0.40, width: 0.95, height: 0.14 },
  itemCode2: { x: 0.02, y: 0.56, width: 0.95, height: 0.14 },
};

/**
 * Default zones for Card Type 2 (New QR Tag with Serial No, Design No, Colour, Art No):
 *  ┌─────────────────────────────────────────────────────────────┐
 *  │ ┌───────┐                                                   │
 *  │ │  QR   │        Rs. 14,830.00                              │
 *  │ │ CODE  │            Inclusive of GST                       │
 *  │ │       │  Serial No  3/2                                   │
 *  │ │       │  Design No  ARTS                                  │
 *  │ └───────┘  Colour     GREEN                                 │
 *  │                                                             │
 *  │            Art No     189563                                │
 *  │      1125/SGT/7523/3/2/RGIV/50208265                        │
 *  │            www.ganpatis.in                                  │
 *  └─────────────────────────────────────────────────────────────┘
 */
export const DEFAULT_ZONES_TYPE2: TagLayout['zones'] = {
  qrCode:    { x: 0.03, y: 0.10, width: 0.32, height: 0.50 }, // Square QR Code on Left
  price:     { x: 0.38, y: 0.06, width: 0.58, height: 0.17 }, // Top-Right "Rs. 14,830.00 Inclusive of GST"
  serialNo:  { x: 0.38, y: 0.23, width: 0.58, height: 0.11 }, // "Serial No 3/2"
  designNo:  { x: 0.38, y: 0.33, width: 0.58, height: 0.11 }, // "Design No ARTS"
  color:     { x: 0.38, y: 0.43, width: 0.58, height: 0.11 }, // "Colour GREEN"
  artNo:     { x: 0.30, y: 0.56, width: 0.67, height: 0.13 }, // "Art No 189563"
  itemCode2: { x: 0.04, y: 0.69, width: 0.92, height: 0.11 }, // "1125/SGT/7523/3/2/RGIV/50208265"
};

/** Default zones matching typical Ganpati tag layout (backwards-compatible alias) */
export const DEFAULT_ZONES: TagLayout['zones'] = DEFAULT_ZONES_TYPE1;

export async function saveTagLayout(layout: TagLayout, cardType: CardLayoutType = 'type1'): Promise<void> {
  const key = cardType === 'type2' ? TAG_LAYOUT_KEY_TYPE2 : TAG_LAYOUT_KEY_TYPE1;
  const layoutWithMeta = { ...layout, cardType };
  await AsyncStorage.setItem(key, JSON.stringify(layoutWithMeta));
  if (cardType === 'type1') {
    await AsyncStorage.setItem(TAG_LAYOUT_KEY_V1, JSON.stringify(layoutWithMeta));
  }
}

export async function getTagLayout(cardType: CardLayoutType = 'type1'): Promise<TagLayout | null> {
  try {
    const key = cardType === 'type2' ? TAG_LAYOUT_KEY_TYPE2 : TAG_LAYOUT_KEY_TYPE1;
    const raw = await AsyncStorage.getItem(key);
    if (raw) return JSON.parse(raw) as TagLayout;

    // Fallback to legacy key if type1
    if (cardType === 'type1') {
      const legacyRaw = await AsyncStorage.getItem(TAG_LAYOUT_KEY_V1);
      if (legacyRaw) return JSON.parse(legacyRaw) as TagLayout;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearTagLayout(cardType?: CardLayoutType): Promise<void> {
  if (cardType === 'type2') {
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_TYPE2);
  } else if (cardType === 'type1') {
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_TYPE1);
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_V1);
  } else {
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_TYPE1);
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_TYPE2);
    await AsyncStorage.removeItem(TAG_LAYOUT_KEY_V1);
  }
}

export async function saveActiveCardType(cardType: CardLayoutType): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_CARD_TYPE_KEY, cardType);
}

export async function getActiveCardType(): Promise<CardLayoutType> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_CARD_TYPE_KEY);
    if (raw === 'type1' || raw === 'type2' || raw === 'auto') {
      return raw;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * Convert a FieldZone (0.0–1.0 fractions) to absolute pixel coords given
 * the pixel dimensions of the image.
 */
export function zoneToPixels(
  zone: FieldZone,
  imgW: number,
  imgH: number
): { originX: number; originY: number; width: number; height: number } {
  return {
    originX: Math.max(0, Math.round(zone.x * imgW)),
    originY: Math.max(0, Math.round(zone.y * imgH)),
    width: Math.min(imgW, Math.round(zone.width * imgW)),
    height: Math.min(imgH, Math.round(zone.height * imgH)),
  };
}

