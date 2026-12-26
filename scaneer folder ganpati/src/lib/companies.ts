import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface CompanyInfo {
  name: string;
  iconName: string;
  tagline: string;
  iconBg: string;
  iconColor: string;
  isCustom?: boolean;
}

export const DEFAULT_COMPANIES: Record<string, CompanyInfo> = {
  'ganpati-textiles': {
    name: 'GANPATI TEXTILES',
    iconName: 'shirt-outline',
    tagline: 'Premium Sarees & Ethnic Fabrics',
    iconBg: '#E0E7FF',
    iconColor: '#4338CA',
    isCustom: false,
  },
  'shri-ganpati-textiles': {
    name: 'SHRI GANPATI TEXTILES',
    iconName: 'cube-outline',
    tagline: 'Wholesale Garment Packages & Logistics',
    iconBg: '#CCFBF1',
    iconColor: '#0F766E',
    isCustom: false,
  },
  'ganpati-exports': {
    name: 'GANPATI EXPORTS',
    iconName: 'globe-outline',
    tagline: 'International Textile Distribution',
    iconBg: '#FEF3C7',
    iconColor: '#B45309',
    isCustom: false,
  },
};

// Fallback constant for backwards compatibility
export const COMPANIES = DEFAULT_COMPANIES;
export type CompanyId = string;

const STORAGE_CUSTOM_COMPANIES_KEY = 'ganpatis_custom_companies';

type Listener = () => void;
const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.warn('Companies listener error:', e);
    }
  });
}

// In-memory cache for synchronous fallbacks
let companiesCache: Record<string, CompanyInfo> = { ...DEFAULT_COMPANIES };

/**
 * Fetch custom companies from AsyncStorage
 */
export async function getCustomCompanies(): Promise<Record<string, CompanyInfo>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_CUSTOM_COMPANIES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch (error) {
    console.error('Failed to load custom companies:', error);
    return {};
  }
}

/**
 * Fetch all companies (Default + Custom)
 */
export async function getAllCompanies(): Promise<Record<string, CompanyInfo>> {
  const custom = await getCustomCompanies();
  const all = { ...DEFAULT_COMPANIES, ...custom };
  companiesCache = all;
  return all;
}

/**
 * Synchronous lookup with cache
 */
export function getCompanyInfo(id?: string | null): CompanyInfo {
  if (!id) return DEFAULT_COMPANIES['ganpati-textiles'];
  if (companiesCache[id]) return companiesCache[id];
  if (DEFAULT_COMPANIES[id]) return DEFAULT_COMPANIES[id];
  return {
    name: id.toUpperCase().replace(/-/g, ' '),
    iconName: 'business-outline',
    tagline: 'Business Workspace',
    iconBg: '#EDE5DA',
    iconColor: '#5C4A38',
    isCustom: true,
  };
}

/**
 * Add a new custom brand/company
 */
export async function addCustomCompany(info: {
  name: string;
  tagline?: string;
  iconName?: string;
  iconBg?: string;
  iconColor?: string;
}): Promise<string> {
  const trimmedName = info.name.trim();
  if (!trimmedName) {
    throw new Error('Please enter a brand name.');
  }

  // Generate safe slug ID (e.g. "Royal Silks" -> "royal-silks")
  let slug = trimmedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) {
    slug = `brand-${Date.now()}`;
  }

  const custom = await getCustomCompanies();
  const all = { ...DEFAULT_COMPANIES, ...custom };

  if (all[slug]) {
    // If slug exists, append timestamp
    slug = `${slug}-${Date.now().toString().slice(-4)}`;
  }

  const newCompany: CompanyInfo = {
    name: trimmedName.toUpperCase(),
    tagline: (info.tagline || 'Custom Brand Workspace').trim(),
    iconName: info.iconName || 'pricetag-outline',
    iconBg: info.iconBg || '#EDE5DA',
    iconColor: info.iconColor || '#5C4A38',
    isCustom: true,
  };

  const updated = { ...custom, [slug]: newCompany };
  await AsyncStorage.setItem(STORAGE_CUSTOM_COMPANIES_KEY, JSON.stringify(updated));
  companiesCache = { ...DEFAULT_COMPANIES, ...updated };
  notifyListeners();
  return slug;
}

/**
 * Delete a custom brand/company
 */
export async function deleteCustomCompany(id: string): Promise<void> {
  if (DEFAULT_COMPANIES[id]) {
    throw new Error('Cannot delete default system brands.');
  }

  const custom = await getCustomCompanies();
  if (!custom[id]) return;

  delete custom[id];
  await AsyncStorage.setItem(STORAGE_CUSTOM_COMPANIES_KEY, JSON.stringify(custom));
  companiesCache = { ...DEFAULT_COMPANIES, ...custom };
  notifyListeners();
}

export const isValidCompanyId = (id: string): boolean => {
  return Boolean(id && typeof id === 'string');
};

export const BRAND_ICON_OPTIONS = [
  { name: 'pricetag-outline', label: 'Tag' },
  { name: 'shirt-outline', label: 'Apparel' },
  { name: 'sparkles-outline', label: 'Luxury' },
  { name: 'bag-handle-outline', label: 'Fashion' },
  { name: 'diamond-outline', label: 'Premium' },
  { name: 'cut-outline', label: 'Tailor' },
  { name: 'cube-outline', label: 'Wholesale' },
  { name: 'globe-outline', label: 'Export' },
  { name: 'storefront-outline', label: 'Store' },
  { name: 'business-outline', label: 'Corporate' },
  { name: 'ribbon-outline', label: 'Boutique' },
  { name: 'color-palette-outline', label: 'Fabrics' },
] as const;

export const BRAND_COLOR_PRESETS = [
  { name: 'Bronze & Cream', bg: '#EDE5DA', color: '#5C4A38' },
  { name: 'Royal Indigo', bg: '#E0E7FF', color: '#4338CA' },
  { name: 'Emerald Teal', bg: '#CCFBF1', color: '#0F766E' },
  { name: 'Amber Gold', bg: '#FEF3C7', color: '#B45309' },
  { name: 'Rose Crimson', bg: '#FFE4E6', color: '#BE123C' },
  { name: 'Violet Purple', bg: '#EDE9FE', color: '#6D28D9' },
  { name: 'Sky Blue', bg: '#E0F2FE', color: '#0369A1' },
] as const;

/**
 * React hook to access and manage brands/companies
 */
export function useCompanies() {
  const [companies, setCompanies] = useState<Record<string, CompanyInfo>>(DEFAULT_COMPANIES);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const all = await getAllCompanies();
      setCompanies(all);
    } catch (e) {
      console.warn('Failed to load companies:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    listeners.add(load);
    return () => {
      listeners.delete(load);
    };
  }, [load]);

  const companyList = Object.entries(companies).map(([id, info]) => ({
    id,
    ...info,
  }));

  const handleAdd = async (info: {
    name: string;
    tagline?: string;
    iconName?: string;
    iconBg?: string;
    iconColor?: string;
  }) => {
    const slug = await addCustomCompany(info);
    await load();
    return slug;
  };

  const handleDelete = async (id: string) => {
    await deleteCustomCompany(id);
    await load();
  };

  return {
    companies,
    companyList,
    loading,
    addCompany: handleAdd,
    deleteCompany: handleDelete,
    refreshCompanies: load,
  };
}
