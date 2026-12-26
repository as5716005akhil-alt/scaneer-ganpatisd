import React, { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCompanyInfo, type CompanyId } from '../lib/companies';
import {
  getServerSettings,
  saveServerSettings,
  testServerConnection,
  getDefaultServerSettings,
  autoDetectLocalServer,
  isServerConfigured,
  type ServerSettings,
  type DiscoveredServer,
} from '../utils/serverStorage';
import { useResponsive } from '../utils/responsive';
import { QrServerScannerModal } from './QrServerScannerModal';

interface SettingsModalProps {
  visible: boolean;
  companyId?: CompanyId;
  onClose: () => void;
  onSwitchCompany?: () => void;
  onSettingsSaved?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  companyId,
  onClose,
  onSwitchCompany,
  onSettingsSaved,
}) => {
  const { isSmallScreen, moderateScale } = useResponsive();
  const defaults = getDefaultServerSettings(companyId);
  const [serverAddress, setServerAddress] = useState(defaults.serverAddress);
  const [exportPath, setExportPath] = useState(defaults.exportPath);
  const [importPath, setImportPath] = useState(defaults.importPath);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notConfigured, setNotConfigured] = useState(true);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const [detecting, setDetecting] = useState(false);
  const [discoveredServers, setDiscoveredServers] = useState<DiscoveredServer[]>([]);
  const [detectMessage, setDetectMessage] = useState<string | null>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      loadSettings();
    }
  }, [visible, companyId]);

  const loadSettings = async () => {
    const s = await getServerSettings(companyId);
    setServerAddress(s.serverAddress);
    setExportPath(s.exportPath);
    setImportPath(s.importPath);
    setUsername(s.username || '');
    setPassword(s.password || '');
    setNotConfigured(!isServerConfigured(s));
    setTestResult(null);
    setDiscoveredServers([]);
    setDetectMessage(null);
  };

  const handleAutoDetect = async () => {
    setDetecting(true);
    setDetectMessage(null);
    setDiscoveredServers([]);

    const res = await autoDetectLocalServer(companyId);
    setDetecting(false);
    setDetectMessage(res.message);
    if (res.success && res.servers) {
      setDiscoveredServers(res.servers);
      if (res.servers.length === 1) {
        setServerAddress(res.servers[0].serverAddress);
      }
    }
  };

  const handleServerQrScanned = async (scannedUrl: string) => {
    setServerAddress(scannedUrl);
    setTesting(true);
    setTestResult(null);
    const tempSettings: ServerSettings = {
      serverAddress: scannedUrl,
      exportPath,
      importPath,
      username,
      password,
    };
    const res = await testServerConnection(tempSettings, companyId);
    setTesting(false);
    setTestResult(res);

    if (res.success) {
      await saveServerSettings(tempSettings, companyId);
      if (onSettingsSaved) onSettingsSaved();
      setNotConfigured(false);
      Alert.alert(
        '✅ Connected via QR Code!',
        `Successfully reached local server:\n${scannedUrl}\n\nServer address saved!`
      );
    } else {
      Alert.alert(
        'QR Code Scanned',
        `Server address set to ${scannedUrl}.\n\nNotice: ${res.message}\n\nMake sure start-server.bat is running on your PC and both devices are on the same network.`
      );
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const tempSettings: ServerSettings = {
      serverAddress,
      exportPath,
      importPath,
      username,
      password,
    };
    const res = await testServerConnection(tempSettings, companyId);
    setTesting(false);
    setTestResult(res);
  };

  const handleSave = async () => {
    if (!serverAddress.trim()) {
      Alert.alert('Invalid Address', 'Please enter a valid local server address (e.g. http://192.168.1.100:5000 or http://127.0.0.1:5000)');
      return;
    }
    const newSettings: ServerSettings = {
      serverAddress: serverAddress.trim(),
      exportPath: exportPath.trim() || defaults.exportPath,
      importPath: importPath.trim() || defaults.importPath,
      username: username.trim(),
      password: password.trim(),
    };
    await saveServerSettings(newSettings, companyId);
    if (onSettingsSaved) onSettingsSaved();
    const companyInfo = getCompanyInfo(companyId);
    const companyName = companyInfo?.name || companyId || 'Workspace';
    Alert.alert('Settings Saved', `Local server settings for "${companyName}" updated successfully.`);
    onClose();
  };

  const handleResetDefaults = () => {
    const d = getDefaultServerSettings(companyId);
    setServerAddress(d.serverAddress);
    setExportPath(d.exportPath);
    setImportPath(d.importPath);
    setUsername('');
    setPassword('');
    setTestResult(null);
    setDiscoveredServers([]);
    setDetectMessage(null);
  };

  const companyInfo = getCompanyInfo(companyId);

  useEffect(() => {
    if (visible) {
      const onBackPress = () => {
        if (isQrScannerOpen) {
          setIsQrScannerOpen(false);
          return true;
        }
        onClose();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }
  }, [visible, isQrScannerOpen, onClose]);

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
            <Text style={[styles.headerTitle, { fontSize: moderateScale(13.5) }]} numberOfLines={1}>
              SERVER STORAGE SETTINGS
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
          {/* Active Company Switch Card */}
          {companyId && (
            <View style={styles.companyProfileCard}>
              <View style={styles.companyProfileInfo}>
                <View style={[styles.companyIconBadge, { backgroundColor: companyInfo?.iconBg || '#DDD0C2' }]}>
                  <Ionicons
                    name={(companyInfo?.iconName as any) || 'business'}
                    size={20}
                    color={companyInfo?.iconColor || '#5C4A38'}
                  />
                </View>
                <View style={styles.companyTextCol}>
                  <Text style={styles.companySectionLabel}>ACTIVE BRAND PROFILE</Text>
                  <Text style={styles.companyProfileName} numberOfLines={1}>
                    {companyInfo?.name || companyId}
                  </Text>
                  <Text style={styles.companyProfileTagline} numberOfLines={1}>
                    {companyInfo?.tagline || ''}
                  </Text>
                </View>
              </View>

              {onSwitchCompany && (
                <TouchableOpacity
                  style={styles.switchCompanyBtn}
                  onPress={onSwitchCompany}
                  activeOpacity={0.8}
                >
                  <Ionicons name="swap-horizontal" size={14} color="#FFFFFF" />
                  <Text style={styles.switchCompanyBtnText}>SWITCH / ADD BRAND</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Server Not Configured Warning Banner */}
          {notConfigured && (
            <View style={styles.warningBanner}>
              <Ionicons name="warning-outline" size={18} color="#92400E" />
              <View style={styles.warningBannerText}>
                <Text style={styles.warningBannerTitle}>Server Address Not Configured</Text>
                <Text style={styles.warningBannerDesc}>
                  The app cannot sync with your PC until you set a server address.{`\n`}
                  Scan the PC QR code or tap <Text style={{ fontWeight: '900' }}>SCAN NETWORK</Text> below.
                </Text>
              </View>
            </View>
          )}

          {/* Info Card */}
          <View style={styles.infoCard}>
            <Ionicons name="server-outline" size={20} color="#5C4A38" />
            <View style={styles.infoCardTextCol}>
              <Text style={styles.infoCardTitle}>Local Storage Server Setup</Text>
              <Text style={styles.infoCardDesc}>
                Auto-detect or configure your local PC storage server over your Wi-Fi network.
              </Text>
            </View>
          </View>

          {/* Fast Presets Card */}
          <View style={styles.presetsCard}>
            <Text style={styles.presetsTitle}>QUICK CONNECTION PRESETS</Text>
            <View style={styles.presetsRow}>
              <TouchableOpacity
                style={[styles.presetBtn, styles.presetBtnQr]}
                onPress={() => setIsQrScannerOpen(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="qr-code-outline" size={14} color="#5C4A38" />
                <Text style={[styles.presetBtnText, styles.presetBtnTextQr]}>
                  📷 Scan PC QR Code
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.presetBtn}
                onPress={handleAutoDetect}
                disabled={detecting}
                activeOpacity={0.8}
              >
                {detecting ? (
                  <ActivityIndicator size="small" color="#5C4A38" />
                ) : (
                  <>
                    <Ionicons name="radio-outline" size={14} color="#5C4A38" />
                    <Text style={styles.presetBtnText}>📶 Scan Wi-Fi</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Auto Detect Network Section */}
          <View style={styles.autoDetectCard}>
            <View style={styles.autoDetectHeaderRow}>
              <View style={styles.autoDetectTitleGroup}>
                <Ionicons name="search-outline" size={16} color="#5C4A38" />
                <Text style={styles.autoDetectTitle}>WI-FI AUTO-DETECTION</Text>
              </View>
              <TouchableOpacity
                style={styles.detectBtn}
                onPress={handleAutoDetect}
                disabled={detecting}
              >
                {detecting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="search-outline" size={13} color="#FFFFFF" />
                    <Text style={styles.detectBtnText}>SCAN NETWORK</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <Text style={styles.firewallNote}>
              💡 Run <Text style={{ fontWeight: '900' }}>start-server.bat</Text> on your PC and make sure phone and PC are connected to the same Wi-Fi.
            </Text>

            {detectMessage && (
              <Text style={styles.detectMessageText}>{detectMessage}</Text>
            )}

            {discoveredServers.length > 0 && (
              <View style={styles.discoveredList}>
                {discoveredServers.map((server, idx) => (
                  <View key={idx} style={[styles.discoveredItem, isSmallScreen && styles.discoveredItemStacked]}>
                    <View style={styles.discoveredInfo}>
                      <Text style={styles.discoveredAddress} numberOfLines={1}>{server.serverAddress}</Text>
                      <View style={styles.discoveredBadgeGroup}>
                        <View
                          style={[
                            styles.authBadge,
                            server.authRequired ? styles.authRequiredBadge : styles.openAccessBadge,
                          ]}
                        >
                          <Text
                            style={[
                              styles.authBadgeText,
                              server.authRequired ? styles.authRequiredText : styles.openAccessText,
                            ]}
                          >
                            {server.authRequired ? 'AUTH REQ' : 'OPEN'}
                          </Text>
                        </View>
                        {server.isCurrent && (
                          <View style={styles.currentBadge}>
                            <Text style={styles.currentBadgeText}>SELECTED</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.selectServerBtn}
                      onPress={() => setServerAddress(server.serverAddress)}
                    >
                      <Text style={styles.selectServerBtnText}>Use Server</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Form Controls */}
          <View style={styles.sectionGroup}>
            <Text style={styles.label}>LOCAL SERVER ADDRESS (URL / IP) *</Text>
            <Text style={styles.subLabel}>e.g., http://192.168.1.100:5000</Text>
            <View style={styles.inputRow}>
              <Ionicons
                name="wifi-outline"
                size={16}
                color="#7D6450"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={serverAddress}
                onChangeText={setServerAddress}
                placeholder="http://192.168.1.100:5000"
                placeholderTextColor="#B8A898"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.inputQrBtn}
                onPress={() => setIsQrScannerOpen(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="qr-code-outline" size={15} color="#5C4A38" />
                <Text style={styles.inputQrBtnText}>SCAN</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Optional Authentication Card */}
          <View style={styles.sectionGroup}>
            <Text style={styles.label}>SERVER AUTHENTICATION (OPTIONAL)</Text>
            <Text style={styles.subLabel}>Leave blank unless server has authentication enabled</Text>
            <View style={styles.inputRow}>
              <Ionicons name="person-outline" size={16} color="#7D6450" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                placeholder="Username (e.g., admin)"
                placeholderTextColor="#B8A898"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={[styles.inputRow, { marginTop: 6 }]}>
              <Ionicons name="lock-closed-outline" size={16} color="#7D6450" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor="#B8A898"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 4 }}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={16}
                  color="#7D6450"
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.sectionGroup}>
            <Text style={styles.label}>DATA EXPORT ENDPOINT PATH *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="cloud-upload-outline" size={16} color="#7D6450" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={exportPath}
                onChangeText={setExportPath}
                placeholder="/api/export"
                placeholderTextColor="#B8A898"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          <View style={styles.sectionGroup}>
            <Text style={styles.label}>DATA IMPORT ENDPOINT PATH *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="cloud-download-outline" size={16} color="#7D6450" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={importPath}
                onChangeText={setImportPath}
                placeholder="/api/import"
                placeholderTextColor="#B8A898"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          {/* Test Connection Button */}
          <TouchableOpacity
            style={styles.testBtn}
            onPress={handleTestConnection}
            disabled={testing}
          >
            {testing ? (
              <ActivityIndicator color="#5C4A38" size="small" />
            ) : (
              <>
                <Ionicons name="pulse-outline" size={16} color="#5C4A38" />
                <Text style={styles.testBtnText}>TEST SERVER CONNECTION</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Test Connection Output Status Badge */}
          {testResult && (
            <View
              style={[
                styles.statusBadge,
                testResult.success ? styles.statusSuccess : styles.statusError,
              ]}
            >
              <Ionicons
                name={testResult.success ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={testResult.success ? '#065F46' : '#991B1B'}
              />
              <Text
                style={[
                  styles.statusText,
                  testResult.success ? styles.statusSuccessText : styles.statusErrorText,
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          )}

          {/* Action Buttons */}
          <View style={styles.actionGroup}>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>SAVE SETTINGS</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.resetBtn} onPress={handleResetDefaults}>
              <Ionicons name="refresh-outline" size={15} color="#7D6450" />
              <Text style={styles.resetBtnText}>Restore Defaults</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* QR Code Scanner Modal */}
        <QrServerScannerModal
          visible={isQrScannerOpen}
          onClose={() => setIsQrScannerOpen(false)}
          onServerScanned={handleServerQrScanned}
        />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  header: {
    backgroundColor: '#5C4A38',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 14,
  },
  companyProfileCard: {
    backgroundColor: '#F8F3EE',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  companyProfileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  companyIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#DDD0C2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyTextCol: {
    flex: 1,
  },
  companySectionLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#7D6450',
    letterSpacing: 0.8,
  },
  companyProfileName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#5C4A38',
    marginTop: 1,
  },
  companyProfileTagline: {
    fontSize: 11,
    color: 'rgba(61, 46, 32, 0.65)',
    marginTop: 1,
  },
  switchCompanyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#5C4A38',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  switchCompanyBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  warningBannerText: {
    flex: 1,
    gap: 2,
  },
  warningBannerTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: '#92400E',
  },
  warningBannerDesc: {
    fontSize: 11,
    color: '#78350F',
    lineHeight: 15,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 12,
  },
  infoCardTextCol: {
    flex: 1,
    gap: 2,
  },
  infoCardTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#5C4A38',
  },
  infoCardDesc: {
    fontSize: 11,
    color: 'rgba(61, 46, 32, 0.7)',
    lineHeight: 14,
  },
  presetsCard: {
    backgroundColor: '#F8F3EE',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 8,
  },
  presetsTitle: {
    fontSize: 10,
    fontWeight: '900',
    color: 'rgba(61, 46, 32, 0.7)',
    letterSpacing: 0.5,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDE5DA',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 5,
  },
  presetBtnQr: {
    backgroundColor: '#EDE5DA',
    borderColor: '#C9B9A8',
  },
  presetBtnTextQr: {
    color: '#5C4A38',
    fontWeight: '900',
  },
  presetBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#5C4A38',
  },
  presetBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  inputQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    marginLeft: 6,
  },
  inputQrBtnText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#5C4A38',
  },
  autoDetectCard: {
    backgroundColor: '#F8F3EE',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 10,
  },
  autoDetectHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  autoDetectTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  autoDetectTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: '#5C4A38',
    letterSpacing: 0.5,
  },
  detectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#5C4A38',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  detectBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  firewallNote: {
    fontSize: 10,
    color: 'rgba(61, 46, 32, 0.65)',
    lineHeight: 14,
    backgroundColor: '#EDE5DA',
    padding: 8,
    borderRadius: 8,
  },
  detectMessageText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5C4A38',
  },
  discoveredList: {
    gap: 6,
    marginTop: 4,
  },
  discoveredItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EDE5DA',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 8,
  },
  discoveredItemStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  discoveredInfo: {
    flex: 1,
    gap: 4,
  },
  discoveredAddress: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  discoveredBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  authRequiredBadge: {
    backgroundColor: '#FEF3C7',
  },
  openAccessBadge: {
    backgroundColor: '#D1FAE5',
  },
  authBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
  },
  authRequiredText: {
    color: '#92400E',
  },
  openAccessText: {
    color: '#065F46',
  },
  currentBadge: {
    backgroundColor: '#5C4A38',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  currentBadgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  selectServerBtn: {
    backgroundColor: '#7D6450',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  selectServerBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  sectionGroup: {
    gap: 4,
  },
  label: {
    fontSize: 10,
    fontWeight: '900',
    color: 'rgba(61, 46, 32, 0.7)',
    letterSpacing: 0.5,
  },
  subLabel: {
    fontSize: 9.5,
    color: 'rgba(61, 46, 32, 0.5)',
    marginBottom: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 10,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 12,
    color: '#3D2E20',
    fontWeight: '600',
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDE5DA',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 6,
    marginTop: 4,
  },
  testBtnText: {
    color: '#5C4A38',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    gap: 8,
  },
  statusSuccess: {
    backgroundColor: '#D1FAE5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  statusError: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  statusText: {
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
  },
  statusSuccessText: {
    color: '#065F46',
    fontWeight: '700',
  },
  statusErrorText: {
    color: '#991B1B',
    fontWeight: '700',
  },
  actionGroup: {
    gap: 8,
    marginTop: 6,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5C4A38',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 6,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDE5DA',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 6,
  },
  resetBtnText: {
    color: '#7D6450',
    fontSize: 11,
    fontWeight: '800',
  },
});
