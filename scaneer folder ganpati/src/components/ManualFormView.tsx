import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { ProductCard } from '../types/card';
import { getCompanyInfo, type CompanyId } from '../lib/companies';
import { addCardToStorage } from '../utils/storage';
import { saveImageToFileSystem } from '../utils/imageUtils';
import { useResponsive } from '../utils/responsive';
import { useGarmentTypes } from '../utils/garmentTypes';

interface ManualFormViewProps {
  selectedCompanyId?: CompanyId | null;
  onCardSaved: (newCard: ProductCard) => void;
  onCancel?: () => void;
}

const STITCH_STATUSES = [
  'READYMADE',
  'UNSTITCHED',
  'SEMI-STITCHED',
];

export const ManualFormView: React.FC<ManualFormViewProps> = ({
  selectedCompanyId,
  onCardSaved,
}) => {
  const { isSmallScreen, bottomContentInset, moderateScale } = useResponsive();
  const { garmentTypes } = useGarmentTypes();
  const [cardType, setCardType] = useState<'type1' | 'type2'>('type2');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('₹');
  const [barcode, setBarcode] = useState('');
  const [vendorNumber, setVendorNumber] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [designNo, setDesignNo] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [productType, setProductType] = useState('Saree');
  const [stitchStatus, setStitchStatus] = useState('READYMADE');
  const [notes, setNotes] = useState('');
  const [productImages, setProductImages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const handleAddPhoto = async (source: 'camera' | 'gallery') => {
    if (productImages.length >= 4) {
      Alert.alert('Limit Reached', 'You can upload up to 4 photos per item.');
      return;
    }

    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Required', 'Camera access is needed to take product photos.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          quality: 0.85,
          allowsEditing: false,
        });
        if (!res.canceled && res.assets && res.assets.length > 0) {
          const fileUri = await saveImageToFileSystem(res.assets[0].uri);
          setProductImages((prev) => [...prev, fileUri]);
        }
      } else {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
          allowsEditing: false,
        });
        if (!res.canceled && res.assets && res.assets.length > 0) {
          const fileUri = await saveImageToFileSystem(res.assets[0].uri);
          setProductImages((prev) => [...prev, fileUri]);
        }
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to pick product photo.');
    }
  };

  const handleRemovePhoto = (index: number) => {
    setProductImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (!barcode.trim() && !itemCode.trim()) {
      Alert.alert('Missing Field', 'Please enter an Item Number or Barcode.');
      return;
    }

    if (!price.trim()) {
      Alert.alert('Missing Price', 'Please enter the sale price.');
      return;
    }

    if (productImages.length === 0) {
      Alert.alert('Product Photo Required', 'Please add at least 1 photo of the item.');
      return;
    }

    setSaving(true);
    const companyIdStr = selectedCompanyId || 'ganpati-textiles';
    const cleanItemNo = (barcode.trim() || itemCode.trim()).toUpperCase();
    const cleanPrice = parseFloat(price.replace(/[^0-9.]/g, '')).toFixed(2);
    const autoTitle = designNo.trim() ? `${designNo.trim()} - ${cleanItemNo}` : cleanItemNo;

    const newCard: ProductCard = {
      id: `manual_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      title: autoTitle,
      barcode: cleanItemNo,
      price: isNaN(parseFloat(cleanPrice)) ? '0.00' : cleanPrice,
      currency: currency,
      vendorNumber: vendorNumber.trim(),
      itemCode1: itemCode.trim() || (designNo ? `Design: ${designNo}` : ''),
      itemCode2: '',
      serialNo: '',
      designNo: designNo.trim(),
      color: color.trim(),
      size: size.trim(),
      cardType: cardType,
      productType: productType || 'Saree',
      stitchStatus: stitchStatus || 'READYMADE',
      category: productType || 'Saree',
      imageUrl: productImages[0] || '',
      images: productImages,
      scannedAt: new Date().toISOString(),
      notes: notes.trim(),
    };

    try {
      await addCardToStorage(newCard, companyIdStr);
      onCardSaved(newCard);
      Alert.alert('Success', `Item "${newCard.title}" added to inventory!`);
      // Reset form
      setPrice('');
      setBarcode('');
      setVendorNumber('');
      setItemCode('');
      setDesignNo('');
      setColor('');
      setSize('');
      setProductType('Saree');
      setStitchStatus('READYMADE');
      setNotes('');
      setProductImages([]);
    } catch (e) {
      Alert.alert('Error', 'Failed to save product card.');
    } finally {
      setSaving(false);
    }
  };

  const companyInfo = getCompanyInfo(selectedCompanyId);
  const companyName = companyInfo?.name || selectedCompanyId || 'Inventory';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: bottomContentInset }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Title Card */}
      <View style={styles.cardHeader}>
        <Ionicons name="create-outline" size={22} color="#5C4A38" />
        <View style={styles.cardHeaderTexts}>
          <Text style={[styles.cardHeaderTitle, { fontSize: moderateScale(14) }]}>
            MANUAL PRODUCT ENTRY
          </Text>
          <Text style={styles.cardHeaderSub} numberOfLines={1}>
            Add new item to {companyName}
          </Text>
        </View>
      </View>

      {/* Product Photos Strip */}
      <View style={styles.section}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>PRODUCT PHOTOS ({productImages.length}/4) *</Text>
          <Text style={styles.subLabel}>First photo is cover</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photoStrip}>
          {productImages.map((uri, idx) => (
            <View key={idx} style={styles.photoThumb}>
              <Image source={{ uri }} style={styles.photoImg} />
              {idx === 0 && (
                <View style={styles.coverBadge}>
                  <Text style={styles.coverBadgeText}>COVER</Text>
                </View>
              )}
              <TouchableOpacity style={styles.removeBtn} onPress={() => handleRemovePhoto(idx)}>
                <Ionicons name="close-circle" size={18} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ))}

          {productImages.length < 4 && (
            <View style={styles.addPhotoGroup}>
              <TouchableOpacity style={styles.addPhotoBtn} onPress={() => handleAddPhoto('camera')}>
                <Ionicons name="camera-outline" size={20} color="#5C4A38" />
                <Text style={styles.addPhotoText}>CAMERA</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.addPhotoBtn} onPress={() => handleAddPhoto('gallery')}>
                <Ionicons name="image-outline" size={20} color="#5C4A38" />
                <Text style={styles.addPhotoText}>GALLERY</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>

      {/* Card Type Selector */}
      <View style={styles.cardTypeRow}>
        <TouchableOpacity
          style={[styles.typeBtn, cardType === 'type2' && styles.typeBtnActive]}
          onPress={() => setCardType('type2')}
        >
          <Ionicons name="qr-code-outline" size={13} color={cardType === 'type2' ? '#FFF' : '#5C4A38'} />
          <Text style={[styles.typeBtnText, cardType === 'type2' && styles.typeBtnTextActive]}>
            Card 2 (QR Tag)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.typeBtn, cardType === 'type1' && styles.typeBtnActive]}
          onPress={() => setCardType('type1')}
        >
          <Ionicons name="barcode-outline" size={13} color={cardType === 'type1' ? '#FFF' : '#5C4A38'} />
          <Text style={[styles.typeBtnText, cardType === 'type1' && styles.typeBtnTextActive]}>
            Card 1 (Barcode)
          </Text>
        </TouchableOpacity>
      </View>

      {/* Common Fill: Item No / Barcode */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>ITEM NO / BARCODE *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 189563 or 187001"
          placeholderTextColor="#94A3B8"
          value={barcode}
          onChangeText={setBarcode}
          autoCapitalize="characters"
        />
        <Text style={styles.subLabel}>Primary 5-7 digit Item Number or Barcode</Text>
      </View>

      {/* Card Type 2 Specific Row: Design No only */}
      {cardType === 'type2' && (
        <View style={styles.inputGroup}>
          <Text style={styles.label}>DESIGN NO</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. D-101"
            placeholderTextColor="#94A3B8"
            value={designNo}
            onChangeText={setDesignNo}
            autoCapitalize="characters"
          />
        </View>
      )}

      {/* Colour & Size */}
      <View style={styles.rowGroup}>
        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={styles.label}>COLOUR</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. GREEN"
            placeholderTextColor="#94A3B8"
            value={color}
            onChangeText={setColor}
            autoCapitalize="characters"
          />
        </View>

        <View style={[styles.inputGroup, { flex: 1 }]}>
          <Text style={styles.label}>SIZE</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. XL, 40, Free Size"
            placeholderTextColor="#94A3B8"
            value={size}
            onChangeText={setSize}
            autoCapitalize="characters"
          />
        </View>
      </View>

      {/* Price & Currency */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>SALE PRICE *</Text>
        <View style={styles.priceRow}>
          <Text style={styles.currencyPrefix}>{currency}</Text>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="14830.00"
            placeholderTextColor="#B8A898"
            keyboardType="numeric"
            value={price}
            onChangeText={setPrice}
          />
        </View>
      </View>

      {/* Vendor Number */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>VENDOR NUMBER</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 1125 or VND-A"
          placeholderTextColor="#B8A898"
          value={vendorNumber}
          onChangeText={setVendorNumber}
          autoCapitalize="characters"
        />
      </View>

      {/* Garment Type Pills */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>GARMENT TYPE *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catStrip}>
          {garmentTypes.map((type) => {
            const isSel = productType.toLowerCase() === type.toLowerCase();
            return (
              <TouchableOpacity
                key={type}
                style={[styles.catPill, isSel && styles.catPillActive]}
                onPress={() => setProductType(type)}
              >
                <Text style={[styles.catText, isSel && styles.catTextActive]}>{type}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Stitch Status Pills */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>STITCH STATUS</Text>
        <View style={styles.stitchStatusRow}>
          {STITCH_STATUSES.map((status) => {
            const isSel = stitchStatus.toUpperCase() === status;
            return (
              <TouchableOpacity
                key={status}
                style={[styles.stitchPill, isSel && styles.stitchPillActive]}
                onPress={() => setStitchStatus(status)}
              >
                <Ionicons
                  name={isSel ? "checkmark-circle" : "ellipse-outline"}
                  size={13}
                  color={isSel ? "#F8F3EE" : "#7D6450"}
                />
                <Text style={[styles.stitchText, isSel && styles.stitchTextActive]}>
                  {status}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Additional Notes */}
      <View style={styles.inputGroup}>
        <Text style={styles.label}>NOTES / DESCRIPTION</Text>
        <TextInput
          style={[styles.input, { height: 58 }]}
          placeholder="Fabric details, work, remarks..."
          placeholderTextColor="#B8A898"
          multiline
          value={notes}
          onChangeText={setNotes}
        />
      </View>

      {/* Save Button */}
      <TouchableOpacity
        style={[styles.saveButton, saving && { opacity: 0.6 }]}
        onPress={handleSave}
        disabled={saving}
      >
        <Ionicons name="checkmark-circle-outline" size={20} color="#F8F3EE" />
        <Text style={styles.saveButtonText}>SAVE ITEM TO INVENTORY</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  content: {
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 14,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  cardHeaderTexts: {
    marginLeft: 10,
    flex: 1,
  },
  cardHeaderTitle: {
    fontWeight: '800',
    color: '#5C4A38',
    letterSpacing: 0.4,
  },
  cardHeaderSub: {
    fontSize: 10.5,
    color: '#7D6450',
    marginTop: 1,
  },
  section: {
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5C4A38',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  subLabel: {
    fontSize: 9.5,
    color: '#7D6450',
  },
  photoStrip: {
    flexDirection: 'row',
  },
  photoThumb: {
    width: 76,
    height: 90,
    borderRadius: 10,
    marginRight: 8,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 3,
    left: 3,
    backgroundColor: 'rgba(74, 124, 89, 0.9)',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  coverBadgeText: {
    color: '#FFFFFF',
    fontSize: 7.5,
    fontWeight: '800',
  },
  removeBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#F8F3EE',
    borderRadius: 10,
  },
  addPhotoGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  addPhotoBtn: {
    width: 76,
    height: 90,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#C9B9A8',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDE5DA',
  },
  addPhotoText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#5C4A38',
    marginTop: 3,
  },
  inputGroup: {
    marginBottom: 10,
  },
  rowGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#3D2E20',
    fontWeight: '600',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencyPrefix: {
    fontSize: 15,
    fontWeight: '800',
    color: '#5C4A38',
    marginRight: 6,
  },
  catStrip: {
    flexDirection: 'row',
  },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    marginRight: 6,
  },
  catPillActive: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  catText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5C4A38',
  },
  catTextActive: {
    color: '#F8F3EE',
  },
  stitchStatusRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 4,
  },
  stitchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  stitchPillActive: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  stitchText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#5C4A38',
  },
  stitchTextActive: {
    color: '#F8F3EE',
  },
  cardTypeRow: {
    flexDirection: 'row',
    backgroundColor: '#DDD0C2',
    padding: 5,
    borderRadius: 12,
    gap: 5,
    marginBottom: 10,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  typeBtnActive: {
    backgroundColor: '#5C4A38',
  },
  typeBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  typeBtnTextActive: {
    color: '#F8F3EE',
  },
  saveButton: {
    backgroundColor: '#5C4A38',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 8,
    marginBottom: 10,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    gap: 6,
  },
  saveButtonText: {
    color: '#F8F3EE',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
