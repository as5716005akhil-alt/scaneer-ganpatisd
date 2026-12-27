import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { sanitizeServerAddress } from '../utils/serverStorage';
import { useResponsive } from '../utils/responsive';

interface QrServerScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onServerScanned: (serverUrl: string) => void;
}

export const QrServerScannerModal: React.FC<QrServerScannerModalProps> = ({
  visible,
  onClose,
  onServerScanned,
}) => {
  const { moderateScale } = useResponsive();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const handleRequestCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const res = await requestPermission();
      if (!res?.granted) {
        setCameraError(
          Platform.OS === 'web'
            ? 'Browser camera permission blocked/unavailable. Use "Enter IP Manually" or check site settings.'
            : 'Camera permission was not granted.'
        );
      }
    } catch {
      setCameraError('Could not access camera. Use "Enter IP Manually".');
    }
  }, [requestPermission]);

  useEffect(() => {
    if (!visible) return;
    setScanned(false);
    setTorchOn(false);
    setCameraError(null);

    if (Platform.OS !== 'web') {
      const onBackPress = () => {
        onClose();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }
  }, [visible, onClose]);

  const notifyInvalid = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      setCameraError(`${title}: ${message}`);
      setScanned(false);
      return;
    }
    Alert.alert(title, message, [{ text: 'Scan Again', onPress: () => setScanned(false) }]);
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scanned || !data) return;
    setScanned(true);

    try {
      let rawUrl = data.trim();

      if (rawUrl.startsWith('{') && rawUrl.endsWith('}')) {
        try {
          const parsed = JSON.parse(rawUrl) as {
            url?: string;
            serverAddress?: string;
            server?: string;
          };
          rawUrl = parsed.url || parsed.serverAddress || parsed.server || rawUrl;
        } catch {
          // Non-JSON payload; keep rawUrl as-is.
        }
      }

      const sanitized = sanitizeServerAddress(rawUrl);
      if (sanitized && (sanitized.startsWith('http://') || sanitized.startsWith('https://'))) {
        onServerScanned(sanitized);
        onClose();
      } else {
        notifyInvalid(
          'Invalid QR Code',
          `Not a valid server address: ${rawUrl}`
        );
      }
    } catch {
      notifyInvalid('Scan Error', 'Could not read QR code. Please try again.');
    }
  };

  const canUseCamera = Boolean(permission?.granted) && !cameraError;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <Ionicons name="qr-code-outline" size={20} color="#DDD0C2" />
            <Text style={[styles.headerTitle, { fontSize: moderateScale(15) }]}>
              SCAN PC SERVER QR CODE
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.instructionBanner}>
          <Text style={styles.instructionText}>
            Point your camera at the QR code displayed in the{' '}
            <Text style={styles.boldText}>start-server.bat</Text> terminal window on your PC.
          </Text>
        </View>

        <View style={styles.cameraContainer}>
          {!canUseCamera ? (
            <View style={styles.permissionView}>
              <Ionicons name="camera-outline" size={48} color="#C9B9A8" />
              <Text style={styles.permissionText}>
                {cameraError ||
                  'Camera permission is needed to scan the server QR code.'}
              </Text>
              <TouchableOpacity style={styles.permissionBtn} onPress={handleRequestCamera}>
                <Text style={styles.permissionBtnText}>Enable Camera</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cameraWrapper}>
              <CameraView
                style={StyleSheet.absoluteFillObject}
                facing="back"
                enableTorch={Platform.OS === 'web' ? false : torchOn}
                barcodeScannerSettings={{
                  barcodeTypes: ['qr'],
                }}
                onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
              />

              <View style={styles.overlay}>
                <View style={styles.unfocusedContainer} />
                <View style={styles.middleContainer}>
                  <View style={styles.unfocusedContainer} />
                  <View style={styles.focusedContainer}>
                    <View style={[styles.corner, styles.topLeft]} />
                    <View style={[styles.corner, styles.topRight]} />
                    <View style={[styles.corner, styles.bottomLeft]} />
                    <View style={[styles.corner, styles.bottomRight]} />

                    {scanned ? (
                      <View style={styles.scanningIndicator}>
                        <ActivityIndicator size="large" color="#DDD0C2" />
                        <Text style={styles.connectingText}>Connecting to Server...</Text>
                      </View>
                    ) : (
                      <View style={styles.laserLine} />
                    )}
                  </View>
                  <View style={styles.unfocusedContainer} />
                </View>
                <View style={styles.unfocusedContainer} />
              </View>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              style={[styles.footerBtn, torchOn && styles.footerBtnActive]}
              onPress={() => setTorchOn((prev) => !prev)}
              activeOpacity={0.8}
            >
              <Ionicons name={torchOn ? 'flash' : 'flash-outline'} size={18} color="#FFFFFF" />
              <Text style={styles.footerBtnText}>{torchOn ? 'Flash ON' : 'Flashlight'}</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}

          <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.cancelBtnText}>Enter IP Manually</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#2B1E14' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#5C4A38',
    borderBottomWidth: 1,
    borderBottomColor: '#7D6450',
  },
  headerTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { color: '#FFFFFF', fontWeight: '800', letterSpacing: 0.5 },
  closeBtn: { padding: 6, borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  instructionBanner: {
    backgroundColor: '#3D2E20',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#5C4A38',
  },
  instructionText: { color: '#EDE5DA', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  boldText: { color: '#DDD0C2', fontWeight: '700' },
  cameraContainer: { flex: 1, backgroundColor: '#000000' },
  cameraWrapper: { flex: 1, position: 'relative' },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 10 },
  unfocusedContainer: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.65)' },
  middleContainer: { flexDirection: 'row', height: 260 },
  focusedContainer: {
    width: 260,
    height: 260,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: '#DDD0C2' },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 },
  laserLine: {
    width: '90%',
    height: 2,
    backgroundColor: '#DDD0C2',
    shadowColor: '#DDD0C2',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  scanningIndicator: {
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(61, 46, 32, 0.85)',
    padding: 16,
    borderRadius: 12,
  },
  connectingText: { color: '#DDD0C2', fontWeight: '700', fontSize: 13 },
  permissionView: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, gap: 16 },
  permissionText: { color: '#C9B9A8', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  permissionBtn: { backgroundColor: '#5C4A38', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8 },
  permissionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#3D2E20',
    borderTopWidth: 1,
    borderTopColor: '#5C4A38',
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#5C4A38',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  footerBtnActive: { backgroundColor: '#7D6450' },
  footerBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  cancelBtnText: { color: '#DDD0C2', fontSize: 13, fontWeight: '600' },
});
