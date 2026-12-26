import type { ExtractedCardData, CardLayoutType } from '../types/card';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import { getTagLayout, zoneToPixels, type TagLayout } from './tagLayoutSettings';

// ─────────────────────────────────────────────────────────────────────────────
// GANPATI TAG STRUCTURES:
//
// 🏷️ CARD TYPE 1 (Classic Barcode Tag):
//  ┌───────────────────────────────────────────────────────────────────┐
//  │   GST Included                          (top-right, tiny text)   │
//  │ |||||||||||||||||||   Rs. 22810.00      (barcode + large price)   │
//  │ 181074   READYMADE                      (6-digit Art No + cat)   │
//  │ GCPL75590 SGT 29791                     (Item Code 1)            │
//  │ 4243/SGT/2548/5/4/SENIR/51302265        (Item Code 2, slash-SKU) │
//  │ www.ganpatis.in                         (footer, ignored)        │
//  │ Customer Care : +91 80544 80444         (footer, ignored)        │
//  └───────────────────────────────────────────────────────────────────┘
//
// 📱 CARD TYPE 2 (QR Code Tag with Serial, Design, Colour, Art No):
//  ┌───────────────────────────────────────────────────────────────────┐
//  │ ┌───────┐                                                         │
//  │ │  QR   │                 Rs. 14,830.00                           │
//  │ │ CODE  │                     Inclusive of GST                    │
//  │ │       │       Serial No  3/2                                    │
//  │ │       │       Design No  ARTS                                   │
//  │ └───────┘       Colour     GREEN                                  │
//  │                                                                   │
//  │                 Art No     189563                                 │
//  │          1125/SGT/7523/3/2/RGIV/50208265                          │
//  │                www.ganpatis.in                                    │
//  └───────────────────────────────────────────────────────────────────┘
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORY_WORDS = [
  'READYMADE', 'UNSTITCHED', 'UNSTICHED', 'LEHENGA', 'SUIT',
  'SAREE', 'GOWN', 'DRESS', 'DUPATTA', 'INDO WESTERN', 'FABRIC',
  'KURTA', 'SHIRT', 'BLOUSE', 'SHARARA', 'APPAREL',
];

const FOOTER_PATTERN = /www\.|ganpatis?\.in|customer\s*care|\+91\s*\d/i;
const PRICE_CONTEXT_PATTERN = /rs|mrp|₹|price|gst|incl/i;

/**
 * Fix common thermal/laser OCR character substitutions.
 */
export function repairBrokenDigitsAndLabels(text: string): string {
  // Fix "Rs" prefix variants
  let out = text.replace(/\b(?:P5|R5|RB|PS|A5|RS|Ks)\s*\.?\s*/gi, 'Rs. ');

  // Fix digits inside price lines
  out = out.replace(
    /(Rs\.?\s*|₹\s*|MRP:?\s*)([A-Za-z0-9,. ]+)/gi,
    (_, prefix, numPart) => {
      const fixed = numPart
        .replace(/[Oo]/g, '0')
        .replace(/[Il|]/g, '1')
        .replace(/[Ss]/g, '5')
        .replace(/[Bb]/g, '8')
        .replace(/[Zz]/g, '2')
        .replace(/[Gg]/g, '6');
      return `${prefix}${fixed}`;
    }
  );
  return out;
}

export function cleanOcrLine(line: string): string {
  return line.replace(/[^\x20-\x7E₹]/g, ' ').trim().replace(/\s+/g, ' ');
}

/**
 * Auto-detect whether raw OCR text belongs to Card Type 2 or Card Type 1.
 */
export function detectCardLayoutType(lines: string[]): CardLayoutType {
  const fullText = lines.join('\n');

  let type2Score = 0;
  let type1Score = 0;

  // Card Type 2 specific signatures
  if (/Serial\s*(?:No|N[o0]|#)/i.test(fullText)) type2Score += 5;
  if (/Design\s*(?:No|N[o0]|#)/i.test(fullText)) type2Score += 5;
  if (/Colou?r\b/i.test(fullText)) type2Score += 5;
  if (/Art\s*(?:No|N[o0]|#)\s*[:.\s]?\s*\d{5,7}/i.test(fullText)) type2Score += 6;
  if (/Inclusive\s*of\s*GST/i.test(fullText)) type2Score += 4;
  if (/GREEN|BEIGE|RED|BLUE|PINK|BLACK|WHITE|YELLOW|MAROON|PURPLE|ORANGE/i.test(fullText)) type2Score += 2;

  // Card Type 1 specific signatures
  if (/[|Il]{5,}/.test(fullText)) type1Score += 4; // 1D Barcode graphic lines
  if (/GST\s*Included/i.test(fullText)) type1Score += 4;
  if (/\b\d{5,7}\s+(?:READYMADE|UNSTITCHED|UNSTICHED|SAREE|SUIT|LEHENGA)\b/i.test(fullText)) type1Score += 5;

  console.log(`[CardClassifier] Type 1 Score: ${type1Score} | Type 2 Score: ${type2Score}`);
  return type2Score > type1Score && type2Score >= 4 ? 'type2' : 'type1';
}

// ─────────────────────────────────────────────────────────────────────────────
// CARD TYPE 2 DEDICATED PARSER
// ─────────────────────────────────────────────────────────────────────────────

export function parseCardType2Text(rawLines: string[]): ExtractedCardData {
  const tagLines = rawLines.filter(l => !FOOTER_PATTERN.test(l));
  const fullText = tagLines.join('\n');

  let price = '';
  let currency = '₹';
  let serialNo = '';
  let designNo = '';
  let color = '';
  let artNo = '';
  let itemCode2 = '';
  let category = 'READYMADE';

  // 1. PRICE: e.g. "Rs. 14,830.00", "Rs 14830", "₹14830.00", "14830.00"
  for (const line of tagLines) {
    const m = line.match(/(?:Rs\.?|RS\.?|₹|MRP\s*:?|INR|Price\s*:?)\s*[:=]?\s*([\d,]+\.?\d{0,2})/i);
    if (m && m[1]) {
      let p = m[1].replace(/,/g, '').trim();
      if (parseFloat(p) > 0) {
        if (!p.includes('.')) p += '.00';
        price = p;
        currency = '₹';
        break;
      }
    }
  }

  // Fallback A: Decimal number next to GST / Inclusive line
  if (!price) {
    for (const line of tagLines) {
      if (/GST|Inclusive/i.test(line)) {
        const m = line.match(/([\d,]+\.\d{2})/);
        if (m && m[1]) {
          price = m[1].replace(/,/g, '');
          break;
        }
      }
    }
  }

  // Fallback B: Standalone decimal currency number
  if (!price) {
    for (const line of tagLines) {
      if (line.includes('/') && (line.match(/\//g) || []).length >= 2) continue; // skip SKU
      const m = line.match(/\b(\d{3,6}\.\d{2})\b/);
      if (m && m[1]) {
        price = m[1];
        break;
      }
    }
  }

  // 2. SERIAL NO: e.g. "Serial No 3/2" -> "3/2"
  const serialMatch = fullText.match(/(?:Serial\s*(?:No|N[o0]|#)?|Sr\.?\s*No\.?)\s*[:.\s]?\s*([0-9A-Za-z\/\-]+)/i);
  if (serialMatch && serialMatch[1]) {
    serialNo = serialMatch[1].trim();
  } else {
    // Check line starting with "Serial"
    for (const line of tagLines) {
      if (/^Serial\b/i.test(line)) {
        const parts = line.split(/\s+/);
        if (parts.length >= 3) serialNo = parts.slice(2).join(' ').trim();
        else if (parts.length === 2) serialNo = parts[1].trim();
        break;
      }
    }
  }

  // 3. DESIGN NO: e.g. "Design No ARTS" -> "ARTS"
  const designMatch = fullText.match(/(?:Design\s*(?:No|N[o0]|#)?|Des\.?\s*No\.?|Dsg\.?\s*No\.?)\s*[:.\s]?\s*([A-Za-z0-9\s\-]+?)(?=\s+(?:Colou?r|Colour|Serial|Art|Rs|$))/i);
  if (designMatch && designMatch[1]) {
    designNo = designMatch[1].trim();
  } else {
    for (const line of tagLines) {
      if (/^Design\b/i.test(line)) {
        const parts = line.split(/\s+/);
        if (parts.length >= 3) designNo = parts.slice(2).join(' ').trim();
        else if (parts.length === 2) designNo = parts[1].trim();
        break;
      }
    }
  }

  // Filter out phantom "ARTS" or "ART" matching from Art No tags
  if (designNo && (designNo.toUpperCase() === 'ARTS' || designNo.toUpperCase() === 'ART')) {
    designNo = '';
  }

  // 4. COLOUR: e.g. "Colour GREEN" -> "GREEN"
  const colorMatch = fullText.match(/(?:Colour|Color|Clr)\s*[:.\s]?\s*([A-Za-z\s]+?)(?=\s+(?:Art|Serial|Design|Rs|$))/i);
  if (colorMatch && colorMatch[1]) {
    color = colorMatch[1].trim().toUpperCase();
  } else {
    for (const line of tagLines) {
      if (/^(?:Colour|Color)\b/i.test(line)) {
        const parts = line.split(/\s+/);
        if (parts.length >= 2) color = parts.slice(1).join(' ').trim().toUpperCase();
        break;
      }
    }
  }

  // 5. ART NO: e.g. "Art No 189563" -> "189563"
  const artMatch = fullText.match(/(?:Art\s*(?:No|N[o0]|#)?|Article\s*(?:No|N[o0]|#)?)\s*[:.\s]?\s*([0-9]{5,7})/i);
  if (artMatch && artMatch[1]) {
    artNo = artMatch[1].trim();
  } else {
    // Look for 5-7 digit number on non-price, non-SKU line
    for (const line of tagLines) {
      if (PRICE_CONTEXT_PATTERN.test(line)) continue;
      if ((line.match(/\//g) || []).length >= 2) continue; // skip SKU
      const m = line.match(/\b(\d{5,7})\b/);
      if (m) {
        artNo = m[1];
        break;
      }
    }
  }

  // 6. ITEM CODE 2 (Slash-separated SKU): e.g. "1125/SGT/7523/3/2/RGIV/50208265"
  for (const line of tagLines) {
    const slashCount = (line.match(/\//g) || []).length;
    if (slashCount >= 3) {
      itemCode2 = line.replace(/:/g, '').trim();
      break;
    }
  }

  // 7. CATEGORY detection
  for (const line of tagLines) {
    const upper = line.toUpperCase();
    const found = CATEGORY_WORDS.find(c => upper.includes(c));
    if (found) {
      category = found;
      break;
    }
  }

  // Compose title & Item Code 1
  const title = designNo ? (artNo ? `${designNo} - ${artNo}` : designNo) : (artNo || 'Ganpati Item');
  const itemCode1 = [designNo ? `Design: ${designNo}` : '', serialNo ? `Serial: ${serialNo}` : '']
    .filter(Boolean)
    .join(' | ');

  const confidence = (price && price !== '0.00' && artNo && (designNo || color || serialNo)) ? 0.98
    : (artNo && price) ? 0.85 : 0.60;

  console.log('[Card 2 OCR Parsed]', { price, serialNo, designNo, color, artNo, itemCode2, title });

  return {
    title,
    price: price || '0.00',
    currency,
    barcode: artNo || '',
    itemCode1: itemCode1 || designNo || '',
    itemCode2: itemCode2 || '',
    category,
    color: color || '',
    serialNo: serialNo || '',
    designNo: designNo || '',
    cardType: 'type2',
    rawText: rawLines.join('\n'),
    confidence,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CARD TYPE 1 DEDICATED PARSER (Classic Barcode Tag)
// ─────────────────────────────────────────────────────────────────────────────

export function parseCardType1Text(rawLines: string[]): ExtractedCardData {
  const tagLines = rawLines.filter(l => !FOOTER_PATTERN.test(l));

  let price = '';
  let currency = '₹';
  let artNo = '';
  let category = 'READYMADE';
  let itemCode1 = '';
  let itemCode2 = '';

  // 1. PRICE: e.g. "Rs. 22810.00", "Rs 22810", "₹22810.00", "22810.00"
  for (const line of tagLines) {
    const m = line.match(/(?:Rs\.?|RS\.?|₹|MRP\s*:?|M\.R\.P\s*:?|INR|Price\s*:?)\s*[:=]?\s*([\d,]+\.?\d{0,2})/i);
    if (m && m[1]) {
      let p = m[1].replace(/,(\d{3})/g, '$1');
      p = p.replace(/,(\d{1,2})$/, '.$1');
      if (parseFloat(p) > 0) {
        if (!p.includes('.')) p += '.00';
        price = p;
        currency = '₹';
        break;
      }
    }
  }

  // Fallback A: "GST Included" line
  if (!price) {
    for (const line of tagLines) {
      if (/GST\s*incl/i.test(line)) {
        const m = line.match(/(?:Rs\.?\s*)?([\d,]+\.?\d{0,2})\s*$/i);
        if (m && m[1]) {
          let p = m[1].replace(/,(\d{3})/g, '$1').replace(',', '.');
          if (parseFloat(p) > 0) {
            if (!p.includes('.')) p += '.00';
            price = p;
            currency = '₹';
            break;
          }
        }
      }
    }
  }

  // Fallback B: Decimal number on line with Rs / MRP
  if (!price) {
    for (const line of tagLines) {
      if (PRICE_CONTEXT_PATTERN.test(line)) {
        const m = line.match(/\b(\d{3,6}\.?\d{2})\b/);
        if (m && m[1]) {
          price = m[1];
          if (!price.includes('.')) price += '.00';
          break;
        }
      }
    }
  }

  // Fallback C: Any decimal number on non-SKU lines
  if (!price) {
    for (const line of tagLines) {
      if (line.includes('/') && (line.match(/\//g) || []).length >= 2) continue;
      const m = line.match(/\b(\d{3,6}\.\d{2})\b/);
      if (m && m[1]) {
        price = m[1];
        break;
      }
    }
  }

  // 2. ITEM CODE 2 (slash-separated SKU path)
  for (const line of tagLines) {
    const slashCount = (line.match(/\//g) || []).length;
    if (slashCount >= 3) {
      itemCode2 = line.replace(/:/g, '').trim();
      break;
    }
  }

  // 3. BARCODE / ART NO (Number below barcode graphic lines or next to category)
  let artNoLineIdx = -1;

  for (let i = 0; i < tagLines.length - 1; i++) {
    const line = tagLines[i];
    const isBarGraphicLine = /[|Il]{4,}/.test(line) || /^(?:\||\s|I|1)+$/.test(line);
    if (isBarGraphicLine) {
      const nextLine = tagLines[i + 1];
      const match = nextLine.match(/\b(\d{5,7})\b/);
      if (match) {
        artNo = match[1];
        artNoLineIdx = i + 1;
        const upper = nextLine.toUpperCase();
        const catWord = CATEGORY_WORDS.find(k => upper.includes(k));
        if (catWord) category = catWord;
        break;
      }
    }
  }

  if (!artNo) {
    for (let i = 0; i < tagLines.length; i++) {
      const line = tagLines[i];
      if (line.includes('/') && (line.match(/\//g) || []).length >= 2) continue;
      if (PRICE_CONTEXT_PATTERN.test(line)) continue;

      const upper = line.toUpperCase();
      const catWord = CATEGORY_WORDS.find(k => upper.includes(k));
      const matchDigits = line.match(/\b(\d{5,7})\b/);

      if (matchDigits && catWord) {
        artNo = matchDigits[1];
        category = catWord;
        artNoLineIdx = i;
        break;
      }
    }
  }

  if (!artNo) {
    for (let i = 0; i < tagLines.length; i++) {
      const line = tagLines[i];
      if (line.includes('/') || PRICE_CONTEXT_PATTERN.test(line)) continue;
      const matchDigits = line.match(/\b(\d{5,7})\b/);
      if (matchDigits) {
        const cleanPriceInt = price ? price.split('.')[0] : '';
        if (!cleanPriceInt || matchDigits[1] !== cleanPriceInt) {
          artNo = matchDigits[1];
          artNoLineIdx = i;
          break;
        }
      }
    }
  }

  if (artNo && category === 'READYMADE') {
    for (const line of tagLines) {
      const upper = line.toUpperCase();
      const catWord = CATEGORY_WORDS.find(k => upper.includes(k) && k !== 'READYMADE');
      if (catWord) { category = catWord; break; }
    }
  }

  // 4. ITEM CODE 1
  if (artNoLineIdx >= 0) {
    for (let i = artNoLineIdx + 1; i < tagLines.length; i++) {
      const line = tagLines[i];
      if ((line.match(/\//g) || []).length >= 2) continue;
      if (FOOTER_PATTERN.test(line)) continue;
      if (PRICE_CONTEXT_PATTERN.test(line)) continue;
      if (/^\s*\d{5,7}\s*$/.test(line)) continue;

      if (/[A-Za-z0-9]/.test(line) && line.length >= 3) {
        itemCode1 = line.trim();
        break;
      }
    }
  }

  if (!itemCode1 && itemCode2) {
    const skuIdx = tagLines.findIndex(l =>
      l.trim() === itemCode2.trim() || (l.match(/\//g) || []).length >= 3
    );
    if (skuIdx > 0) {
      for (let i = skuIdx - 1; i >= 0; i--) {
        const line = tagLines[i];
        if (FOOTER_PATTERN.test(line)) continue;
        if (PRICE_CONTEXT_PATTERN.test(line)) continue;
        if (/^\s*\d{5,7}\s*$/.test(line)) continue;
        if (/[A-Za-z]/.test(line) && line.length >= 3) {
          itemCode1 = line.trim();
          break;
        }
      }
    }
  }

  const confidence = (price !== '0.00' && price !== '' && artNo) ? 0.97
    : artNo ? 0.75 : 0.4;

  console.log('[Card 1 OCR Parsed]', { artNo, price, category, itemCode1, itemCode2 });

  return {
    title: artNo || '',
    price: price || '0.00',
    currency,
    barcode: artNo || '',
    itemCode1: itemCode1 || '',
    itemCode2: itemCode2 || '',
    category,
    cardType: 'type1',
    rawText: rawLines.join('\n'),
    confidence,
  };
}

/**
 * Extracts clean Art No / Barcode from raw 1D Barcode or 2D QR Code data.
 * When the scanned code contains a slash (e.g. "189574/17" or "189563/3/2"),
 * it strictly takes ONLY the Art No number before the slash, ignoring
 * the slash and everything after it.
 */
export function extractArtNoFromBarcodeOrQr(scannedData: string): string {
  if (!scannedData || typeof scannedData !== 'string') return '';
  let trimmed = scannedData.trim();

  // If there's a prefix like 'Art:', 'Art No:', 'ART: ', remove it first
  trimmed = trimmed.replace(/^(?:Art\s*(?:No|N[o0]|#)?|Article\s*(?:No|N[o0]|#)?|Barcode|Code|SKU)[:.\s_-]*/i, '');

  // If it's a URL, extract the art number path segment
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const m = trimmed.match(/(?:item|art|product|p)?\/([0-9]{4,10})/i);
    if (m && m[1]) {
      return m[1];
    }
  }

  // The Art No is strictly the number BEFORE the slash '/' (e.g. '189574/17' -> '189574')
  if (trimmed.includes('/')) {
    const beforeSlash = trimmed.split('/')[0].trim();
    if (beforeSlash) {
      trimmed = beforeSlash;
    }
  }

  // Extract sequence of digits
  const digitMatch = trimmed.match(/(\d{4,12})/);
  if (digitMatch && digitMatch[1]) {
    return digitMatch[1];
  }

  return trimmed;
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED PARSER
// ─────────────────────────────────────────────────────────────────────────────

export function parseExtractedText(
  rawText: string,
  forcedCardType?: CardLayoutType,
  hardwareBarcode?: string
): ExtractedCardData {
  if (!rawText || rawText.trim().length === 0) {
    const cleanArtNo = hardwareBarcode ? extractArtNoFromBarcodeOrQr(hardwareBarcode) : '';
    return {
      title: cleanArtNo || '',
      price: '0.00',
      currency: '₹',
      barcode: cleanArtNo || '',
      itemCode1: '',
      itemCode2: '',
      category: 'READYMADE',
      serialNo: '',
      designNo: '',
      color: '',
      cardType: forcedCardType || 'auto',
      qrCodeData: hardwareBarcode || '',
      rawText: '',
      confidence: cleanArtNo ? 0.95 : 0,
    };
  }

  const repairedText = repairBrokenDigitsAndLabels(rawText);
  const rawLines = repairedText
    .split('\n')
    .map(cleanOcrLine)
    .filter(l => l.length >= 2);

  // Determine card layout type
  const targetType = (forcedCardType && forcedCardType !== 'auto')
    ? forcedCardType
    : detectCardLayoutType(rawLines);

  console.log(`[OCR Processing] Parsing as Card Type: ${targetType}`);

  const parsed = targetType === 'type2'
    ? parseCardType2Text(rawLines)
    : parseCardType1Text(rawLines);

  // If a hardware barcode/QR was scanned, prioritize it for 100% accurate Art No!
  if (hardwareBarcode) {
    const cleanArtNo = extractArtNoFromBarcodeOrQr(hardwareBarcode);
    if (cleanArtNo) {
      console.log(`[Hardware Scanner] Feeding accurate Barcode/Art No: ${cleanArtNo} (replacing OCR "${parsed.barcode}")`);
      parsed.barcode = cleanArtNo;
      parsed.qrCodeData = hardwareBarcode;
      if (!parsed.title || parsed.title.includes('Ganpati') || /^\d+$/.test(parsed.title)) {
        parsed.title = parsed.designNo ? `${parsed.designNo} - ${cleanArtNo}` : cleanArtNo;
      }
      parsed.confidence = Math.max(parsed.confidence, 0.98);
    }
  }

  return parsed;
}

// ─────────────────────────────────────────────────────────────────────────────
// OCR ENGINES & PIPELINE
// ─────────────────────────────────────────────────────────────────────────────

let isMlKitAvailable: boolean | null = null;

async function runMlKitOcr(imageUri: string): Promise<string> {
  if (isMlKitAvailable === false) return '';
  try {
    const result = await TextRecognition.recognize(imageUri);
    isMlKitAvailable = true;
    return result?.text ?? '';
  } catch (e: any) {
    if (e?.message?.includes("doesn't seem to be linked") || e?.message?.includes('managed workflow')) {
      isMlKitAvailable = false;
      return '';
    }
    console.warn('ML Kit OCR notice:', e?.message || e);
    return '';
  }
}

async function runLocalServerOcr(imageUri: string): Promise<string> {
  try {
    const { getServerUrl } = require('./serverStorage');
    const serverUrl = await getServerUrl();
    if (!serverUrl) return '';

    const base64 = await FileSystem.readAsStringAsync(imageUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    const response = await fetch(`${serverUrl}/api/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: base64 }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data?.success && data.text) {
        console.log('[Local Server OCR] Text extracted successfully');
        return data.text;
      }
    }
  } catch (err: any) {
    console.warn('Local Server OCR notice:', err?.message || err);
  }
  return '';
}

async function runOnlineOcr(imageUri: string): Promise<string> {
  try {
    const base64 = await FileSystem.readAsStringAsync(imageUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const formData = new FormData();
    formData.append('base64image', `data:image/jpeg;base64,${base64}`);
    formData.append('language', 'eng');
    formData.append('isOverlayRequired', 'false');
    formData.append('scale', 'true');
    formData.append('detectOrientation', 'true');
    formData.append('OCREngine', '2');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      headers: { apikey: 'K87884148788957' },
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const json = await response.json();
    return json?.ParsedResults?.[0]?.ParsedText ?? '';
  } catch (e) {
    // Retry with backup key
    try {
      const base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const formData = new FormData();
      formData.append('base64image', `data:image/jpeg;base64,${base64}`);
      formData.append('language', 'eng');
      formData.append('isOverlayRequired', 'false');
      formData.append('scale', 'true');
      formData.append('detectOrientation', 'true');
      formData.append('OCREngine', '2');

      const res2 = await fetch('https://api.ocr.space/parse/image', {
        method: 'POST',
        headers: { apikey: 'helloworld' },
        body: formData,
      });
      const json2 = await res2.json();
      return json2?.ParsedResults?.[0]?.ParsedText ?? '';
    } catch {
      return '';
    }
  }
}

function scoreOcrText(text: string): number {
  let score = 0;
  if (/Rs\.?\s*\d{3,}/i.test(text)) score += 15;
  if (/\b\d{5,7}\b/.test(text)) score += 12;
  if (/Serial\s*(?:No|N[o0]|#)/i.test(text)) score += 10;
  if (/Design\s*(?:No|N[o0]|#)/i.test(text)) score += 10;
  if (/Colou?r\b/i.test(text)) score += 8;
  if (/READYMADE|UNSTICHED|UNSTITCHED|LEHENGA|SAREE|SUIT/i.test(text)) score += 6;
  if (/[A-Z0-9]{2,}\/[A-Z0-9]{2,}\/\d/.test(text)) score += 8;
  if (/ganpati|GST|Inclusive/i.test(text)) score += 3;
  score += Math.min(text.length / 20, 5);
  return score;
}

export async function performOcrScan(
  imageUri: string,
  onProgress?: (progress: number, status: string) => void,
  forcedCardType?: CardLayoutType,
  hardwareBarcode?: string
): Promise<ExtractedCardData> {
  if (onProgress) onProgress(10, 'Reading tag image...');

  let bestText = '';
  let bestScore = 0;

  // PASS 1: Native ML-Kit OCR (if available in native custom client)
  if (isMlKitAvailable !== false) {
    if (onProgress) onProgress(20, 'Scanning tag text...');
    bestText = await runMlKitOcr(imageUri);
    bestScore = scoreOcrText(bestText);

    if (bestScore < 30 && isMlKitAvailable) {
      if (onProgress) onProgress(40, 'Refining OCR resolution...');
      try {
        const hi = await ImageManipulator.manipulateAsync(
          imageUri,
          [{ resize: { width: 1800 } }],
          { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
        );
        const hiText = await runMlKitOcr(hi.uri);
        const hiScore = scoreOcrText(hiText);
        if (hiScore > bestScore) {
          bestText = hiText;
          bestScore = hiScore;
        }
      } catch { /* skip */ }
    }
  }

  // PASS 2: High-Speed Local Server OCR (Offline Tesseract via PC server on Wi-Fi)
  if (bestScore < 20) {
    if (onProgress) onProgress(50, 'Processing via local server OCR...');
    const localText = await runLocalServerOcr(imageUri);
    const localScore = scoreOcrText(localText);
    if (localScore > bestScore) {
      bestText = localText;
      bestScore = localScore;
    }
  }

  // PASS 3: Cloud OCR Engine (Fallback when PC server is not reachable)
  if (bestScore < 15) {
    if (onProgress) onProgress(75, 'Running OCR engine...');
    const onlineText = await runOnlineOcr(imageUri);
    const onlineScore = scoreOcrText(onlineText);
    if (onlineScore > bestScore) {
      bestText = onlineText;
      bestScore = onlineScore;
    }
  }

  if (onProgress) onProgress(100, 'Tag Scan Complete!');
  return parseExtractedText(bestText, forcedCardType, hardwareBarcode);
}

