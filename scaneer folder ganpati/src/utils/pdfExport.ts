import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';
import type { ProductCard } from '../types/card';
import { fileUriToBase64, hasCardImage } from './imageUtils';

export async function generatePdfCatalogAsync(cards: ProductCard[], includePrice: boolean = true): Promise<string> {
  const cardsWithPhotos = (cards || []).filter(hasCardImage);
  if (cardsWithPhotos.length === 0) return '';

  // Convert file:// paths to base64 data URIs for embedding in HTML/PDF
  const pdfCards = await Promise.all(
    cardsWithPhotos.map(async (card) => {
      const allImages: string[] = card.images && card.images.length > 0
        ? card.images
        : (card.imageUrl ? [card.imageUrl] : []);

      const b64Images = await Promise.all(allImages.map((img) => fileUriToBase64(img)));
      return {
        ...card,
        imageUrl: b64Images[0] || '',
        images: b64Images.filter(Boolean),
      };
    })
  );

  const htmlPages = pdfCards
    .map((card, idx) => {
      const validImages: string[] = card.images && card.images.length > 0
        ? card.images
        : (card.imageUrl ? [card.imageUrl] : []);

      const imgCount = validImages.length;
      let gridClass = 'grid-1';
      let cardHeightClass = 'photo-card-h1';

      if (imgCount === 2) {
        gridClass = 'grid-2';
        cardHeightClass = 'photo-card-h2';
      } else if (imgCount === 3) {
        gridClass = 'grid-3';
        cardHeightClass = 'photo-card-h3';
      } else if (imgCount >= 4) {
        gridClass = 'grid-4';
        cardHeightClass = 'photo-card-h4';
      }

      const photosHtml = imgCount > 0
        ? validImages.slice(0, 4).map((img, i) => `
            <div class="photo-card ${cardHeightClass}">
              <img src="${img}" alt="Photo ${i + 1}" class="photo-img" />
              <div class="photo-badge">Photo ${i + 1} of ${imgCount}</div>
            </div>
          `).join('')
        : `<div class="photo-card ${cardHeightClass}" style="width:100%;"><div class="no-photo">NO PRODUCT PHOTO</div></div>`;

      const garmentType = card.productType || (['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(card.category?.toUpperCase()) ? 'General' : (card.category || 'Saree'));
      const stitchStatus = ['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(card.category?.toUpperCase()) ? card.category : (card.stitchStatus || 'READYMADE');

      return `
        <div class="page">
          <!-- Top Header -->
          <div class="header">
            <div>
              <h1>GANPATI TEXTILES</h1>
              <p>PRODUCT CATALOG SPECIFICATION SHEET</p>
            </div>
            <div class="header-meta">
              <div><strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}</div>
              <div><strong>Item:</strong> ${idx + 1} of ${pdfCards.length}</div>
            </div>
          </div>

          <!-- EQUAL SIZED PRODUCT PHOTOS SHOWCASE -->
          <div class="photos-container">
            <div class="photos-grid ${gridClass}">
              ${photosHtml}
            </div>
          </div>

          <!-- PRODUCT METADATA CARD -->
          <div class="metadata-card">
            <div class="title-row">
              <h2 class="product-title">${card.title || 'Untitled Product'}</h2>
              <span class="category-badge">${garmentType.toUpperCase()} · ${stitchStatus.toUpperCase()}</span>
            </div>

            <div class="specs-grid">
              <div class="spec-pill">
                <span class="label">ITEM NO / BARCODE</span>
                <span class="val">${card.barcode || '—'}</span>
              </div>
              <div class="spec-pill">
                <span class="label">DESIGN NO</span>
                <span class="val">${card.designNo || card.itemCode1 || '—'}</span>
              </div>
              <div class="spec-pill">
                <span class="label">COLOUR</span>
                <span class="val">${card.color || 'Standard'}</span>
              </div>
              <div class="spec-pill">
                <span class="label">SIZE</span>
                <span class="val">${card.size || 'Free Size'}</span>
              </div>
              <div class="spec-pill">
                <span class="label">GARMENT TYPE</span>
                <span class="val">${garmentType}</span>
              </div>
              <div class="spec-pill">
                <span class="label">STITCH STATUS</span>
                <span class="val">${stitchStatus}</span>
              </div>
              <div class="spec-pill">
                <span class="label">VENDOR NO</span>
                <span class="val">${card.vendorNumber || '—'}</span>
              </div>
              <div class="spec-pill">
                <span class="label">SCANNED DATE</span>
                <span class="val">${card.scannedAt ? new Date(card.scannedAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN')}</span>
              </div>
              ${
                card.serialNo
                  ? `
              <div class="spec-pill">
                <span class="label">SERIAL NO</span>
                <span class="val">${card.serialNo}</span>
              </div>`
                  : ''
              }
              ${
                card.itemCode2
                  ? `
              <div class="spec-pill">
                <span class="label">SLASH-SKU</span>
                <span class="val">${card.itemCode2}</span>
              </div>`
                  : ''
              }
            </div>
          </div>

          ${
            includePrice
              ? `
          <!-- SALE PRICE BANNER -->
          <div class="price-banner">
            <span class="price-label">ESTIMATED SALE PRICE</span>
            <span class="price-val">${card.currency || '₹'}${card.price || '0.00'}</span>
          </div>
          `
              : ''
          }
        </div>
      `;
    })
    .join('');

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 8mm 10mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background: #EDE5DA; color: #3D2E20; }
          .page { page-break-after: always; min-height: 96vh; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
          
          .header { background: linear-gradient(135deg, #5C4A38 0%, #3D2E20 100%); color: #ffffff; padding: 12px 18px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; }
          .header h1 { margin: 0; font-size: 19px; font-weight: 900; letter-spacing: 0.8px; }
          .header p { margin: 2px 0 0 0; font-size: 10.5px; color: #DDD0C2; font-weight: 600; }
          .header-meta { text-align: right; font-size: 10.5px; color: #DDD0C2; }
          
          /* PHOTOS GRID - Dynamic layout with 100% equal image sizes */
          .photos-container { width: 100%; background: #F8F3EE; border: 1.5px solid #C9B9A8; border-radius: 12px; padding: 10px; }
          .photos-grid { display: grid; gap: 10px; width: 100%; }
          .grid-1 { grid-template-columns: 1fr; max-width: 460px; margin: 0 auto; }
          .grid-2 { grid-template-columns: 1fr 1fr; }
          .grid-3 { grid-template-columns: 1fr 1fr 1fr; }
          .grid-4 { grid-template-columns: 1fr 1fr; }
          
          .photo-card { position: relative; background: #FFFFFF; border: 1px solid #C9B9A8; border-radius: 8px; overflow: hidden; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
          .photo-card-h1 { height: 350px; }
          .photo-card-h2 { height: 280px; }
          .photo-card-h3 { height: 230px; }
          .photo-card-h4 { height: 185px; }
          
          .photo-img { width: 100%; height: 100%; object-fit: contain; background: #F8F3EE; }
          .photo-badge { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(61, 46, 32, 0.85); color: #FFFFFF; font-size: 9px; font-weight: 800; text-align: center; padding: 3px 0; letter-spacing: 0.5px; }
          .no-photo { font-size: 13px; font-weight: 700; color: #7D6450; text-align: center; padding: 50px 0; }
          
          /* PRODUCT METADATA CARD */
          .metadata-card { border: 1.5px solid #C9B9A8; border-radius: 10px; padding: 12px 16px; background: #F8F3EE; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
          .title-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #C9B9A8; }
          .product-title { margin: 0; font-size: 17px; font-weight: 900; color: #5C4A38; }
          .category-badge { background: #EDE5DA; color: #5C4A38; font-size: 10px; font-weight: 800; padding: 4px 10px; border-radius: 6px; border: 1px solid #C9B9A8; }
          
          .specs-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
          .spec-pill { background: #EDE5DA; border: 1px solid #C9B9A8; padding: 6px 10px; border-radius: 6px; display: flex; flex-direction: column; gap: 2px; }
          .spec-pill .label { font-size: 8.5px; font-weight: 800; color: #7D6450; letter-spacing: 0.3px; }
          .spec-pill .val { font-size: 12px; font-weight: 800; color: #3D2E20; }
          
          /* PRICE BANNER */
          .price-banner { background: linear-gradient(135deg, #5C4A38 0%, #3D2E20 100%); color: #FFFFFF; border-radius: 10px; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; }
          .price-label { font-size: 12px; font-weight: 800; color: #DDD0C2; }
          .price-val { font-size: 22px; font-weight: 900; color: #F8F3EE; }
        </style>
      </head>
      <body>
        ${htmlPages}
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html: htmlContent });
  return uri;
}

export async function sharePdfCatalog(cards: ProductCard[], includePrice: boolean = true): Promise<boolean> {
  if (!cards || cards.length === 0) return false;

  const cardsWithPhotos = cards.filter(hasCardImage);
  if (cardsWithPhotos.length === 0) {
    Alert.alert(
      'No Photos Attached',
      'Only products with photos can be exported to PDF catalog. Please add photos to your items first.'
    );
    return false;
  }

  try {
    const pdfUri = await generatePdfCatalogAsync(cardsWithPhotos, includePrice);
    if (!pdfUri) return false;

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(pdfUri, {
        mimeType: 'application/pdf',
        dialogTitle: `Share PDF Catalog (${includePrice ? 'With Price' : 'Without Price'})`,
        UTI: 'com.adobe.pdf',
      });
      return true;
    }
    return false;
  } catch (err) {
    console.error('Error sharing PDF catalog:', err);
    return false;
  }
}
