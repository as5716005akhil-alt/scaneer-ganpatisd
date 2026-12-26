import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { syncLocalStorageToCloud } from '../utils/serverStorage';

interface Props {
  companyId?: string;
  localStorageKey?: string;
  onSyncComplete?: () => void;
}

export default function CloudSyncButton({
  companyId = 'ganpati-textiles',
  localStorageKey,
  onSyncComplete,
}: Props) {
  const [loading, setLoading] = useState(false);

  const handlePress = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const result = await syncLocalStorageToCloud({ companyId, localStorageKey });
      Alert.alert(
        result.success ? 'Cloud Sync Done' : 'Cloud Sync Status',
        result.message
      );
      if (result.success && onSyncComplete) {
        onSyncComplete();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.btn, loading && styles.btnDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color="#ffffff" size="small" />
      ) : (
        <Text style={styles.btnText}>Sync to Cloud</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: '#16a34a',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 130,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  btnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
});