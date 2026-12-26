export type CardLayoutType = 'type1' | 'type2' | 'auto';

export interface ProductCard {
  id: string;
  title: string;
  price: string;
  currency: string;
  barcode: string;       // Large number below barcode / Art No
  vendorNumber?: string; // Vendor code/number manually entered by user
  itemCode1?: string;    // First small text line / Design info
  itemCode2?: string;    // Second small text line / Slash SKU
  productType?: string;  // Garment Type: Saree, Gown, Lehenga, Sharara, Suit, etc.
  stitchStatus?: string; // Stitch Status: READYMADE, UNSTITCHED, SEMI-STITCHED
  category: string;      // Legacy / display category
  imageUrl?: string;     // Primary catalog cover photo
  images?: string[];     // Array of up to 4 product photos
  color?: string;        // Color / Fabric description (e.g. GREEN, BEIGE)
  size?: string;         // Garment Size (e.g. S, M, L, XL, XXL, 38, 40, 42, Free Size)
  serialNo?: string;     // Serial No from Card Type 2 (e.g. 3/2)
  designNo?: string;     // Design No from Card Type 2 (e.g. ARTS)
  cardType?: CardLayoutType; // 'type1' (Barcode) | 'type2' (QR Code) | 'auto'
  qrCodeData?: string;   // Data extracted from 2D QR Code
  scannedAt: string;
  notes?: string;
  isFromCatalog?: boolean; // When true: all text fields are locked — only photos can be added
}

export interface ExtractedCardData {
  title: string;
  price: string;
  currency: string;
  barcode: string;       // Large number below barcode / Art No (e.g. 189563)
  vendorNumber?: string; // Vendor code/number manually entered by user
  itemCode1?: string;    // First small text line
  itemCode2?: string;    // Second small text line (Slash-SKU)
  productType?: string;  // Garment Type: Saree, Gown, Lehenga, Sharara, Suit, etc.
  stitchStatus?: string; // Stitch Status: READYMADE, UNSTITCHED, SEMI-STITCHED
  category: string;
  color?: string;        // Colour field (e.g. GREEN)
  size?: string;         // Garment Size (e.g. S, M, L, XL, XXL, 38, 40, 42, Free Size)
  serialNo?: string;     // Serial No (e.g. 3/2)
  designNo?: string;     // Design No (e.g. ARTS)
  cardType?: CardLayoutType;
  qrCodeData?: string;
  rawText: string;
  confidence: number;
}

