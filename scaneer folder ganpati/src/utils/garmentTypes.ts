import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const DEFAULT_GARMENT_TYPES = [
  'Saree',
  'Gown',
  'Lehenga',
  'Kurti',
  'Anarkali',
  'Palazzo',
  'Sherwani',
  'Sharara',
  'Suit',
  'Dress',
  'Dupatta',
  'Indo Western',
  'Fabric',
  'Other',
] as const;

export const POPULAR_SUGGESTIONS = [
  'Kurti',
  'Anarkali',
  'Sherwani',
  'Blouse',
  'Kaftan',
  'Palazzo',
  'Choli',
  'Dhoti',
  'Cord Set',
  'Jacket',
] as const;

const STORAGE_CUSTOM_GARMENT_TYPES_KEY = 'ganpatis_custom_garment_types';

type Listener = () => void;
const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.warn('Garment types listener error:', e);
    }
  });
}

/**
 * Fetch all stored custom garment types
 */
export async function getCustomGarmentTypes(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_CUSTOM_GARMENT_TYPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error('Failed to load custom garment types:', error);
    return [];
  }
}

/**
 * Save custom garment types to storage
 */
export async function saveCustomGarmentTypes(customTypes: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_CUSTOM_GARMENT_TYPES_KEY, JSON.stringify(customTypes));
    notifyListeners();
  } catch (error) {
    console.error('Failed to save custom garment types:', error);
  }
}

/**
 * Add a new custom garment type
 * Returns the sanitized added name, or throws an error message if invalid
 */
export async function addCustomGarmentType(name: string): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Please enter a garment type name.');
  }

  // Format: Title Case (e.g. "kurti" -> "Kurti")
  const formatted = trimmed
    .split(' ')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');

  const currentCustom = await getCustomGarmentTypes();

  // Check if it exists in default or existing custom list (case-insensitive)
  const isDefault = DEFAULT_GARMENT_TYPES.some(
    (t) => t.toLowerCase() === formatted.toLowerCase()
  );
  const isCustom = currentCustom.some(
    (t) => t.toLowerCase() === formatted.toLowerCase()
  );

  if (isDefault || isCustom) {
    throw new Error(`"${formatted}" is already in the garment types list.`);
  }

  const updated = [...currentCustom, formatted];
  await saveCustomGarmentTypes(updated);
  return formatted;
}

/**
 * Delete a custom garment type
 */
export async function removeCustomGarmentType(name: string): Promise<void> {
  const currentCustom = await getCustomGarmentTypes();
  const updated = currentCustom.filter(
    (t) => t.toLowerCase() !== name.toLowerCase()
  );
  await saveCustomGarmentTypes(updated);
}

/**
 * React hook to access and manage garment types
 */
export function useGarmentTypes() {
  const [customTypes, setCustomTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTypes = useCallback(async () => {
    try {
      const stored = await getCustomGarmentTypes();
      setCustomTypes(stored);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTypes();
    listeners.add(loadTypes);
    return () => {
      listeners.delete(loadTypes);
    };
  }, [loadTypes]);

  // Combined all types (Default + Custom)
  const allGarmentTypes = [
    ...DEFAULT_GARMENT_TYPES.filter((t) => t !== 'Other'),
    ...customTypes,
    'Other',
  ];

  // For Filter bar: ['All', ...Default, ...Custom, 'Other']
  const categories = [
    'All',
    ...DEFAULT_GARMENT_TYPES.filter((t) => t !== 'Other'),
    ...customTypes,
    'Other',
  ];

  const handleAddType = async (name: string): Promise<string> => {
    const added = await addCustomGarmentType(name);
    await loadTypes();
    return added;
  };

  const handleRemoveType = async (name: string): Promise<void> => {
    await removeCustomGarmentType(name);
    await loadTypes();
  };

  return {
    garmentTypes: allGarmentTypes,
    customGarmentTypes: customTypes,
    categories,
    loading,
    addGarmentType: handleAddType,
    removeGarmentType: handleRemoveType,
    reloadGarmentTypes: loadTypes,
  };
}
