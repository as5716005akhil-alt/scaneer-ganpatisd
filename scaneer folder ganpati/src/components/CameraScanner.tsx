import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  SafeAreaView,
  ScrollView,
  Alert,
  BackHandler,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import type { ExtractedCardData, CardLayoutType } from '../types/card';
import { performOcrScan, parseExtractedText } from '../utils/ocrScanner';
import { getActiveCardType, saveActiveCardType } from '../utils/tagLayoutSettings';
import { useResponsive } from '../utils/responsive';

interface CameraScannerProps {
  visible: boolean;
  onScanComplete: (data: ExtractedCardData, imageUri: string) => void;
  onCancel: () => void;
}

export const CameraScanner: React.FC<CameraScannerProps> = ({ visible, onScanComplete, onCancel }) => {
  const { isSmallScreen, moderateScale } = useResponsive();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [selectedCardType, setSelectedCardType] = useState<CardLayoutType>('auto');
  const [detectedBarcode, setDetectedBarcode] = useState<{ type: string; data: string } | null>(null);
  const cameraRef = useRef<any>(null);

  useEffect(() => {
    if (visible) {
      if (!permission?.granted) {
        requestPermission();
      }
      loadCardTypePreference();
      setDetectedBarcode(null);

      const onBackPress = () => {
        onCancel();
        return true;
      };

      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }
  }, [visible, onCancel]);

  const loadCardTypePreference = async () => {
    const saved = await getActiveCardType();
    setSelectedCardType(saved || 'auto');
  };

  const handleCardTypeSelect = async (type: CardLayoutType) => {
    setSelectedCardType(type);
    await saveActiveCardType(type);
  };

  const toggleCameraFacing = () => {
    setFacing(current => (current === 'back' ? 'front' : 'back'));
  };

  const processImageUri = async (uri: string, barcodeData?: string) => {
    setProcessing(true);
    const activeBarcode = barcodeData || detectedBarcode?.data;
    try {
      const data = await performOcrScan(
        uri,
        (pct, msg) => {
          setProgressPct(pct);
          setProgressMsg(msg);
        },
        selectedCardType,
        activeBarcode
      );

      onScanComplete(data, uri);
    } catch (error) {
      console.warn('OCR Scan Error:', error);
      const fallback = parseExtractedText('', selectedCardType, activeBarcode);
      onScanComplete(fallback, uri);
    } finally {
      setProcessing(false);
      setProgressPct(0);
      setProgressMsg('');
      setDetectedBarcode(null);
    }
  };

  const handleTakePicture = async () => {
    if (!cameraRef.current || processing) return;
    try {
      setProcessing(true);
      setProgressPct(15);
      setProgressMsg('Capturing tag photo...');

      let photo: any = null;
      try {
        photo = await cameraRef.current.takePictureAsync({
          quality: 0.9,
          base64: false,
        });
      } catch (firstErr: any) {
        console.warn('Initial takePictureAsync notice, retrying:', firstErr?.message || firstErr);
        await new Promise((resolve) => setTimeout(resolve, 120));
        photo = await cameraRef.current.takePictureAsync({
          quality: 0.75,
          base64: false,
        }).catch((e: any) => {
          console.warn('Second takePictureAsync error:', e?.message || e);
          return null;
        });
      }

      if (photo?.uri) {
        // Process full high-resolution image directly so no text or price edges are cut off
        await processImageUri(photo.uri, detectedBarcode?.data);
      } else {
        console.warn('takePictureAsync returned null after attempts');
        setProcessing(false);
        Alert.alert('Capture Error', 'Could not capture photo. Please tap capture again or pick an image from gallery.');
      }
    } catch (err) {
      console.warn('Camera capture error fallback:', err);
      setProcessing(false);
      Alert.alert('Capture Error', 'Failed to capture photo. Please try again.');
    }
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        base64: false
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        await processImageUri(result.assets[0].uri);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
      Alert.alert('Error', 'Could not pick image from gallery.');
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onCancel}>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.goldSubtitle, { fontSize: moderateScale(11.5) }]}>
              GANPATI TAG SCANNER
            </Text>
            <Text style={styles.headerDesc} numberOfLines={1}>
              Align tag within the frame and tap capture
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
              <Ionicons name="close" size={17} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Card Type Selector Horizontal Pill Bar */}
        <View style={styles.typePillBarContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.typePillBar}
          >
            <TouchableOpacity
              style={[styles.typePill, selectedCardType === 'auto' && styles.typePillActive]}
              onPress={() => handleCardTypeSelect('auto')}
            >
              <Ionicons
                name="sparkles-outline"
                size={12}
                color={selectedCardType === 'auto' ? '#FFF' : '#DDD0C2'}
              />
              <Text style={[styles.typePillText, selectedCardType === 'auto' && styles.typePillTextActive]}>
                Auto Detect
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.typePill, selectedCardType === 'type2' && styles.typePillActive]}
              onPress={() => handleCardTypeSelect('type2')}
            >
              <Ionicons
                name="qr-code-outline"
                size={12}
                color={selectedCardType === 'type2' ? '#FFF' : '#DDD0C2'}
              />
              <Text style={[styles.typePillText, selectedCardType === 'type2' && styles.typePillTextActive]}>
                Card 2 (QR Tag)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.typePill, selectedCardType === 'type1' && styles.typePillActive]}
              onPress={() => handleCardTypeSelect('type1')}
            >
              <Ionicons
                name="barcode-outline"
                size={12}
                color={selectedCardType === 'type1' ? '#FFF' : '#DDD0C2'}
              />
              <Text style={[styles.typePillText, selectedCardType === 'type1' && styles.typePillTextActive]}>
                Card 1 (Barcode)
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Viewport */}
        <View style={styles.cameraContainer}>
          {!permission?.granted ? (
            <View style={styles.permissionView}>
              <Text style={styles.permissionText}>Camera permission is required to scan product tags.</Text>
              <TouchableOpacity style={styles.btnGold} onPress={requestPermission}>
                <Text style={styles.btnGoldText}>Grant Camera Permission</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnOutline} onPress={handlePickImage}>
                <Ionicons name="image-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.btnOutlineText}>Upload Tag Image</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cameraWrapper}>
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFillObject}
                facing={facing}
                barcodeScannerSettings={{
                  barcodeTypes: [
                    'qr',
                    'code128',
                    'code39',
                    'code93',
                    'ean13',
                    'ean8',
                    'upc_a',
                    'upc_e',
                    'itf14',
                    'codabar',
                    'pdf417',
                    'aztec',
                    'datamatrix',
                  ],
                }}
                onBarcodeScanned={processing ? undefined : (result: any) => {
                  if (result?.data && typeof result.data === 'string' && result.data.trim()) {
                    setDetectedBarcode({ type: result.type || 'barcode', data: result.data.trim() });
                  }
                }}
              />

              {/* Real-time Hardware Barcode / QR Detected Lock Badge */}
              {detectedBarcode && !processing && (
                <View style={styles.detectedLockBanner}>
                  <View style={styles.detectedLockDot} />
                  <Ionicons
                    name={detectedBarcode.type?.toLowerCase().includes('qr') ? 'qr-code' : 'barcode-outline'}
                    size={14}
                    color="#10B981"
                  />
                  <Text style={styles.detectedLockText} numberOfLines={1}>
                    {detectedBarcode.type?.toLowerCase().includes('qr') ? 'QR Tag' : 'Barcode'} Locked: {detectedBarcode.data}
                  </Text>
                </View>
              )}

              {/* Scan Frame Overlay Guidelines */}
              <View style={styles.overlayFrameContainer}>
                {selectedCardType === 'type2' ? (
                  // Card Type 2 Frame (QR on left, Details on right)
                  <View style={styles.card2GuideContainer}>
                    <View style={styles.qrGuideBox}>
                      <Ionicons name="qr-code-outline" size={22} color={detectedBarcode?.type?.toLowerCase().includes('qr') ? '#10B981' : '#EC4899'} />
                      <Text style={[styles.qrGuideText, detectedBarcode?.type?.toLowerCase().includes('qr') && { color: '#10B981' }]}>
                        {detectedBarcode?.type?.toLowerCase().includes('qr') ? 'QR Locked' : 'QR Code'}
                      </Text>
                    </View>
                    <View style={styles.card2DetailsGuide}>
                      <View style={styles.card2LineGuidePrice}>
                        <Text style={styles.guideLineText} numberOfLines={1}>Rs. Price (Top Right)</Text>
                      </View>
                      <View style={styles.card2LineGuide}>
                        <Text style={styles.guideLineText} numberOfLines={1}>Design / Colour</Text>
                      </View>
                      <View style={styles.card2LineGuideArt}>
                        <Text style={styles.guideLineText} numberOfLines={1}>Item No: 189563</Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  // Card Type 1 / Auto Frame
                  <View style={styles.card1GuideContainer}>
                    <View style={styles.cornerRow}>
                      <View style={[styles.corner, styles.topLeft]} />
                      <View style={[styles.corner, styles.topRight]} />
                    </View>
                    <View style={styles.centerBadgeContainer}>
                      <View style={styles.centerBadge}>
                        <View style={styles.greenPulseDot} />
                        <Text style={styles.centerBadgeText} numberOfLines={1}>
                          Align Tag in Frame & Tap Capture
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cornerRow}>
                      <View style={[styles.corner, styles.bottomLeft]} />
                      <View style={[styles.corner, styles.bottomRight]} />
                    </View>
                  </View>
                )}
              </View>

              {/* Processing Overlay */}
              {processing && (
                <View style={styles.processingOverlay}>
                  <ActivityIndicator size="large" color="#DDD0C2" />
                  <Text style={styles.procTitle}>Extracting Card Details...</Text>
                  <Text style={styles.procMsg}>{progressMsg || 'Processing tag image...'}</Text>
                  <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, { width: `${progressPct || 50}%` }]} />
                  </View>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Controls Footer */}
        <View style={styles.controlsFooter}>
          <View style={styles.shutterRow}>
            {/* Flip camera */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={toggleCameraFacing}
              disabled={processing}
            >
              <Ionicons name="camera-reverse-outline" size={20} color="#5C4A38" />
            </TouchableOpacity>

            {/* Capture button */}
            <TouchableOpacity
              style={[styles.shutterBtn, processing && styles.disabledBtn]}
              onPress={handleTakePicture}
              disabled={processing}
            >
              <View style={styles.shutterInner} />
            </TouchableOpacity>

            {/* Gallery Upload button */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={handlePickImage}
              disabled={processing}
            >
              <Ionicons name="image-outline" size={20} color="#5C4A38" />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#5C4A38',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#5C4A38',
  },
  headerTitleRow: {
    flex: 1,
  },
  goldSubtitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  headerDesc: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrapper: {
    width: '92%',
    aspectRatio: 4 / 3,
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
    maxHeight: '90%',
  },
  overlayFrameContainer: {
    ...StyleSheet.absoluteFillObject,
    padding: 10,
  },
  permissionView: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionText: {
    color: '#ffffff',
    textAlign: 'center',
    fontSize: 13,
    marginBottom: 16,
  },
  btnGold: {
    backgroundColor: '#5C4A38',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  btnGoldText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDD0C2',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnOutlineText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typePillBarContainer: {
    backgroundColor: '#3D2E20',
    paddingVertical: 6,
  },
  typePillBar: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    gap: 6,
    alignItems: 'center',
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  typePillActive: {
    backgroundColor: '#F59E0B',
  },
  typePillText: {
    color: '#DDD0C2',
    fontSize: 9.5,
    fontWeight: '700',
  },
  typePillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  card2GuideContainer: {
    flex: 1,
    flexDirection: 'row',
    padding: 6,
    gap: 8,
  },
  qrGuideBox: {
    width: '38%',
    borderWidth: 2,
    borderColor: '#EC4899',
    borderStyle: 'dashed',
    borderRadius: 10,
    backgroundColor: 'rgba(236, 72, 153, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  qrGuideText: {
    color: '#EC4899',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  card2DetailsGuide: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  card2LineGuidePrice: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  card2LineGuide: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderWidth: 1.5,
    borderColor: '#3B82F6',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  card2LineGuideArt: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  guideLineText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '700',
  },
  card1GuideContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cornerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  corner: {
    width: 20,
    height: 20,
    borderColor: '#DDD0C2',
  },
  topLeft: {
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  topRight: {
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  bottomLeft: {
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  bottomRight: {
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  centerBadgeContainer: {
    alignItems: 'center',
  },
  centerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 5,
  },
  greenPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10b981',
  },
  centerBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  detectedLockBanner: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: '#10B981',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    zIndex: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  detectedLockDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  detectedLockText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  procTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 10,
  },
  procMsg: {
    color: '#DDD0C2',
    fontSize: 11,
    marginTop: 3,
  },
  progressBarBg: {
    width: 140,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 2,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#DDD0C2',
  },
  controlsFooter: {
    backgroundColor: '#F8F3EE',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EDE5DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    borderColor: '#5C4A38',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8F3EE',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  shutterInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#5C4A38',
  },
});
