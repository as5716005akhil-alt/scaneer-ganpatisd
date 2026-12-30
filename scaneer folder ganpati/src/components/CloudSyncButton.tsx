import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { syncLocalStorageToCloud, type SyncProgressInfo } from '../utils/serverStorage';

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
  const [progress, setProgress] = useState<SyncProgressInfo | null>(null);

  const handlePress = async () => {
    if (loading) return;
    setLoading(true);
    setProgress(null);

    try {
      const result = await syncLocalStorageToCloud({
        companyId,
        localStorageKey,
        onProgress: (info) => setProgress(info),
      });

      Alert.alert(
        result.success ? 'Cloud Sync Done' : 'Cloud Sync Status',
        result.message
      );

      if (result.syncedCount > 0 && onSyncComplete) {
        onSyncComplete();
      }
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  const label = loading
    ? progress && progress.total > 0
      ? `Syncing ${progress.done}/${progress.total}`
      : 'Syncing...'
    : 'Sync All to Cloud';

  return (
    <TouchableOpacity
      style={[styles.btn, loading && styles.btnDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={0.8}
    >
      <View style={styles.row}>
        {loading && <ActivityIndicator color="#ffffff" size="small" style={styles.spinner} />}
        <Text style={styles.btnText}>{label}</Text>
      </View>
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
    minWidth: 150,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    marginRight: 8,
  },
  btnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
});
