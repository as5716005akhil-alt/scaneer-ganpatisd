import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  Image,
  TextInput,
  Modal,
  SafeAreaView,
  ScrollView,
  Alert,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductCard } from '../types/card';
import { getCompanyInfo, type CompanyId } from '../lib/companies';
import { sharePdfCatalog } from '../utils/pdfExport';
import { hasCardImage } from '../utils/imageUtils';
import { useResponsive } from '../utils/responsive';
import { useGarmentTypes, POPULAR_SUGGESTIONS } from '../utils/garmentTypes';

interface InventoryListProps {
  cards: ProductCard[];
  selectedCompanyId: CompanyId;
  onDeleteCard: (id: string) => void;
  onDeleteCards?: (ids: string[]) => void;
  onOpenScanner: () => void;
  onEditCard?: (card: ProductCard) => void;
}

// ─── Memoized grid card — only re-renders when its own data changes ───────────
interface InventoryCardProps {
  item: ProductCard;
  isSelected: boolean;
  hasImage: boolean;
  isMultiSelectMode: boolean;
  gridCardWidth: number;
  onPress: () => void;
  onLongPress: () => void;
}

const InventoryCard = React.memo(({
  item,
  isSelected,
  hasImage: _hasImage,
  isMultiSelectMode,
  gridCardWidth,
  onPress,
  onLongPress,
}: InventoryCardProps) => {
  const imgUri = (item.images && item.images[0]) || item.imageUrl || '';
  const firstImg = imgUri;
  const isLocalServer = typeof firstImg === 'string' && firstImg.includes('/images/');

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[
        styles.gridCard,
        { width: gridCardWidth },
        isSelected && styles.gridCardSelected,
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <View style={styles.imageContainer}>
        {imgUri ? (
          <Image source={{ uri: imgUri }} style={styles.coverImage} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderBox}>
            <Ionicons name="shirt-outline" size={28} color="rgba(61, 46, 32, 0.3)" />
          </View>
        )}

        {/* Garment Type & Stitch Status Tag top-left */}
        <View style={styles.badgeRowTop}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText} numberOfLines={1}>
              {item.productType || (['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(item.category?.toUpperCase()) ? 'General' : (item.category || 'Saree'))}
            </Text>
          </View>
          {item.stitchStatus && item.stitchStatus !== 'READYMADE' && (
            <View style={[styles.categoryBadge, { backgroundColor: '#FDE68A' }]}>
              <Text style={[styles.categoryBadgeText, { color: '#92400E' }]} numberOfLines={1}>
                {item.stitchStatus}
              </Text>
            </View>
          )}
          {item.cardType === 'type2' && (
            <View style={styles.cardTypeBadge}>
              <Ionicons name="qr-code" size={7} color="#FFFFFF" />
              <Text style={styles.cardTypeBadgeText}>QR</Text>
            </View>
          )}
        </View>

        {/* Multi-Select Checkmark Indicator top-right */}
        {isMultiSelectMode && (
          <View
            style={[
              styles.multiSelectCheckBadge,
              isSelected ? styles.multiSelectCheckActive : styles.multiSelectCheckInactive,
            ]}
          >
            {isSelected ? (
              <Ionicons name="checkmark-sharp" size={13} color="#FFFFFF" />
            ) : null}
          </View>
        )}

        {/* Price tag overlay bottom-right */}
        <View style={styles.priceOverlayBanner}>
          <Text style={styles.priceOverlayText}>
            {item.currency || '₹'} {item.price}
          </Text>
        </View>

        {/* Multi-photo badge if available */}
        {item.images && item.images.length > 1 && !isMultiSelectMode && (
          <View style={styles.photosCountBadge}>
            <Ionicons name="images-outline" size={9} color="#FFFFFF" />
            <Text style={styles.photosCountBadgeText}>{item.images.length}</Text>
          </View>
        )}

        {/* PC-hosted image badge */}
        {!isMultiSelectMode && isLocalServer && (
          <View style={styles.pcHostedBadge}>
            <Ionicons name="cloud-done-outline" size={8} color="#FFFFFF" />
          </View>
        )}

        {/* Catalogue-imported badge (lock icon) */}
        {item.isFromCatalog && !isMultiSelectMode && (
          <View style={styles.catalogLockBadge}>
            <Ionicons name="lock-closed" size={8} color="#FFFFFF" />
          </View>
        )}

        {/* No Photo Warning for catalogue cards */}
        {item.isFromCatalog && !isMultiSelectMode && (!item.images || item.images.length === 0) && !item.imageUrl && (
          <View style={styles.noPhotoBadge}>
            <Ionicons name="camera-outline" size={8} color="#FFFFFF" />
          </View>
        )}
      </View>

      <View style={styles.cardMetadata}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>

        {/* Key Identifiers: Item No & Design Code */}
        <View style={styles.cardInfoRow}>
          <Text style={styles.cardArtNoText} numberOfLines={1}>
            Item: <Text style={styles.cardInfoValue}>{item.barcode || 'N/A'}</Text>
          </Text>
          {item.designNo ? (
            <View style={styles.cardDesignBadge}>
              <Text style={styles.cardDesignBadgeText} numberOfLines={1}>
                Des: {item.designNo}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Secondary Details: Vendor No, Colour, Size */}
        <View style={styles.cardTagsRow}>
          {item.vendorNumber ? (
            <View style={styles.cardVendorBadge}>
              <Ionicons name="business-outline" size={8.5} color="#5C4A38" />
              <Text style={styles.cardVendorText} numberOfLines={1}>
                V: {item.vendorNumber}
              </Text>
            </View>
          ) : null}
          {item.color ? (
            <View style={styles.cardPillBadge}>
              <Text style={styles.cardPillText} numberOfLines={1}>
                {item.color}
              </Text>
            </View>
          ) : null}
          {item.size ? (
            <View style={[styles.cardPillBadge, styles.cardSizeBadge]}>
              <Text style={[styles.cardPillText, styles.cardSizeText]} numberOfLines={1}>
                {item.size}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
});
// ─────────────────────────────────────────────────────────────────────────────

export const InventoryList: React.FC<InventoryListProps> = ({
  cards,
  selectedCompanyId,
  onDeleteCard,
  onDeleteCards,
  onOpenScanner,
  onEditCard,
}) => {
  const { height, isSmallScreen, gridCardWidth, bottomContentInset, moderateScale } = useResponsive();
  const company = getCompanyInfo(selectedCompanyId);
  const { categories, customGarmentTypes, addGarmentType, removeGarmentType } = useGarmentTypes();

  // Multi-Selection State
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(new Set());
  const isMultiSelectMode = selectedCardIds.size > 0;

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [showPriceFilter, setShowPriceFilter] = useState<boolean>(false);

  // Debounced search handler — fires filter only after 250ms pause in typing
  const handleSearchChange = useCallback((text: string) => {
    setSearch(text);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(text);
    }, 250);
  }, []);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Add Garment Type Modal state
  const [isAddTypeModalOpen, setIsAddTypeModalOpen] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [addTypeError, setAddTypeError] = useState('');
  const [isSubmittingType, setIsSubmittingType] = useState(false);

  // Selected Detail Modal state
  const [selectedCard, setSelectedCard] = useState<ProductCard | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  useEffect(() => {
    const onBackPress = () => {
      if (selectedCard) {
        setSelectedCard(null);
        return true;
      }
      if (isAddTypeModalOpen) {
        setIsAddTypeModalOpen(false);
        setNewTypeName('');
        setAddTypeError('');
        return true;
      }
      if (isMultiSelectMode) {
        handleExitMultiSelect();
        return true;
      }
      if (showPriceFilter) {
        setShowPriceFilter(false);
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [selectedCard, isAddTypeModalOpen, isMultiSelectMode, showPriceFilter]);

  const handleAddCustomType = async (customName?: string) => {
    const targetName = (customName || newTypeName).trim();
    if (!targetName) {
      setAddTypeError('Please enter a garment name');
      return;
    }
    setAddTypeError('');
    setIsSubmittingType(true);
    try {
      const added = await addGarmentType(targetName);
      setSelectedCategory(added);
      setNewTypeName('');
      setIsAddTypeModalOpen(false);
    } catch (err: any) {
      setAddTypeError(err?.message || 'Failed to add garment type');
    } finally {
      setIsSubmittingType(false);
    }
  };

  const handlePromptDeleteCustomType = (typeName: string) => {
    Alert.alert(
      'Remove Garment Type',
      `Are you sure you want to remove "${typeName}" from your custom types?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeGarmentType(typeName);
            if (selectedCategory.toLowerCase() === typeName.toLowerCase()) {
              setSelectedCategory('All');
            }
          },
        },
      ]
    );
  };

  const isPriceFilterActive = Boolean(minPrice.trim() || maxPrice.trim());
  const isAnyFilterActive = isPriceFilterActive || selectedCategory !== 'All' || search.trim().length > 0;

  const handlePricePreset = (min: string, max: string) => {
    setMinPrice(min);
    setMaxPrice(max);
  };

  const handleResetPriceFilter = () => {
    setMinPrice('');
    setMaxPrice('');
  };

  const handleResetAllFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setSelectedCategory('All');
    setMinPrice('');
    setMaxPrice('');
  };

  // Pre-compute lowercased search strings per card — rebuilt only when cards change.
  // This avoids joining 13 fields per card on every filter cycle.
  const searchIndex = useMemo<Map<string, string>>(() => {
    const index = new Map<string, string>();
    for (const c of cards) {
      index.set(
        c.id,
        [
          c.title || '',
          c.barcode || '',
          c.vendorNumber || '',
          c.designNo || '',
          c.size || '',
          c.color || '',
          c.serialNo || '',
          c.itemCode1 || '',
          c.itemCode2 || '',
          c.productType || '',
          c.category || '',
          c.stitchStatus || '',
          c.price || '',
          c.notes || '',
        ]
          .join(' ')
          .toLowerCase()
      );
    }
    return index;
  }, [cards]);

  const filteredCards = useMemo(() => {
    const minVal = minPrice.trim() ? parseFloat(minPrice.replace(/[^0-9.]/g, '')) : null;
    const maxVal = maxPrice.trim() ? parseFloat(maxPrice.replace(/[^0-9.]/g, '')) : null;
    const q = debouncedSearch.toLowerCase().trim();
    const rawTokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return cards.filter((c) => {
      // 1. Universal multi-field text search — uses pre-built searchIndex
      let matchSearch = true;
      if (rawTokens.length > 0) {
        const searchableText = searchIndex.get(c.id) || '';
        matchSearch = rawTokens.every((token) => searchableText.includes(token));
      }

      // 2. Garment Type match
      const cardType = c.productType || (['READYMADE', 'UNSTITCHED', 'SEMI-STITCHED'].includes(c.category?.toUpperCase()) ? 'General' : (c.category || 'Saree'));
      const matchCat =
        selectedCategory === 'All' ||
        cardType.toLowerCase() === selectedCategory.toLowerCase() ||
        (c.category && c.category.toLowerCase() === selectedCategory.toLowerCase());

      // 3. Price range match
      let matchPrice = true;
      const priceNum = parseFloat(c.price.replace(/[^0-9.]/g, ''));
      if (!isNaN(priceNum)) {
        if (minVal !== null && !isNaN(minVal) && priceNum < minVal) {
          matchPrice = false;
        }
        if (maxVal !== null && !isNaN(maxVal) && priceNum > maxVal) {
          matchPrice = false;
        }
      }

      return matchSearch && matchCat && matchPrice;
    });
  }, [cards, searchIndex, debouncedSearch, selectedCategory, minPrice, maxPrice]);

  // Progressive display slicing for 15,000+ items — prevents VirtualizedList 17s lag
  const [displayLimit, setDisplayLimit] = useState(40);

  // Reset display limit when filter criteria changes
  useEffect(() => {
    setDisplayLimit(40);
  }, [debouncedSearch, selectedCategory, minPrice, maxPrice]);

  const displayedCards = useMemo(() => {
    if (filteredCards.length <= 60) return filteredCards;
    return filteredCards.slice(0, displayLimit);
  }, [filteredCards, displayLimit]);

  const handleEndReached = useCallback(() => {
    if (displayLimit < filteredCards.length) {
      setDisplayLimit((prev) => Math.min(prev + 40, filteredCards.length));
    }
  }, [displayLimit, filteredCards.length]);

  const handleToggleSelectCard = useCallback((id: string) => {
    setSelectedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const isAllFilteredSelected =
    filteredCards.length > 0 && filteredCards.every((c) => selectedCardIds.has(c.id));

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      setSelectedCardIds((prev) => {
        const next = new Set(prev);
        filteredCards.forEach((c) => next.delete(c.id));
        return next;
      });
    } else {
      setSelectedCardIds((prev) => {
        const next = new Set(prev);
        filteredCards.forEach((c) => next.add(c.id));
        return next;
      });
    }
  };

  const handleExitMultiSelect = () => {
    setSelectedCardIds(new Set());
  };

  const handleShareSelected = () => {
    const selectedCards = cards.filter((c) => selectedCardIds.has(c.id));
    if (selectedCards.length === 0) return;

    const cardsWithPhotos = selectedCards.filter(hasCardImage);
    if (cardsWithPhotos.length === 0) {
      Alert.alert(
        'No Photos Attached',
        'None of the selected products have photos. Only products with photos can be exported to PDF catalog.'
      );
      return;
    }

    const skippedCount = selectedCards.length - cardsWithPhotos.length;
    const note = skippedCount > 0
      ? `\n\n(${skippedCount} item(s) without photos will be excluded).`
      : '';

    Alert.alert(
      `Share ${cardsWithPhotos.length} Product${cardsWithPhotos.length > 1 ? 's' : ''}`,
      `Choose pricing option for PDF catalog:${note}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Without Price',
          onPress: () => {
            sharePdfCatalog(cardsWithPhotos, false);
            handleExitMultiSelect();
          },
        },
        {
          text: 'With Price (₹)',
          onPress: () => {
            sharePdfCatalog(cardsWithPhotos, true);
            handleExitMultiSelect();
          },
        },
      ]
    );
  };

  const handleDeleteSelected = () => {
    const count = selectedCardIds.size;
    if (count === 0) return;
    Alert.alert(
      `Delete ${count} Product${count > 1 ? 's' : ''}`,
      `Are you sure you want to delete ${count} selected product(s) from inventory? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Delete (${count})`,
          style: 'destructive',
          onPress: async () => {
            const idsToDelete = Array.from(selectedCardIds);
            setSelectedCardIds(new Set());
            if (onDeleteCards) {
              onDeleteCards(idsToDelete);
            } else {
              idsToDelete.forEach((id) => onDeleteCard(id));
            }
          },
        },
      ]
    );
  };

  const renderCardGridItem = useCallback(({ item }: { item: ProductCard }) => {
    const isSelected = selectedCardIds.has(item.id);
    const hasImage = hasCardImage(item);

    return (
      <InventoryCard
        item={item}
        isSelected={isSelected}
        hasImage={hasImage}
        isMultiSelectMode={isMultiSelectMode}
        gridCardWidth={gridCardWidth}
        onPress={() => {
          if (isMultiSelectMode) {
            handleToggleSelectCard(item.id);
          } else if (!hasImage && onEditCard) {
            onEditCard(item);
          } else {
            setSelectedCard(item);
            setActivePhotoIdx(0);
          }
        }}
        onLongPress={() => handleToggleSelectCard(item.id)}
      />
    );
  }, [selectedCardIds, isMultiSelectMode, gridCardWidth, onEditCard, handleToggleSelectCard]);

  const displayImages = selectedCard?.images && selectedCard.images.length > 0
    ? selectedCard.images
    : (selectedCard?.imageUrl ? [selectedCard.imageUrl] : []);

  const modalImgHeight = isSmallScreen ? 220 : 270;

  return (
    <View style={styles.container}>
      {/* Search & Filter Header Strip */}
      <View style={styles.filtersBox}>
        {/* Search Bar + Price Filter Toggle Button */}
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={16} color="rgba(61, 46, 32, 0.45)" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search art, design, vendor, colour, size..."
              placeholderTextColor="#B8A898"
              value={search}
              onChangeText={handleSearchChange}
              clearButtonMode="while-editing"
            />
            {search ? (
              <TouchableOpacity onPress={() => { setSearch(''); setDebouncedSearch(''); }}>
                <Ionicons name="close-circle" size={16} color="rgba(61, 46, 32, 0.4)" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Price Range Filter Toggle Button */}
          <TouchableOpacity
            style={[
              styles.priceFilterToggleBtn,
              (showPriceFilter || isPriceFilterActive) && styles.priceFilterToggleBtnActive,
            ]}
            onPress={() => setShowPriceFilter((prev) => !prev)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="cash-outline"
              size={14}
              color={showPriceFilter || isPriceFilterActive ? '#F8F3EE' : '#5C4A38'}
            />
            <Text
              style={[
                styles.priceFilterToggleBtnText,
                (showPriceFilter || isPriceFilterActive) && styles.priceFilterToggleBtnTextActive,
              ]}
            >
              Price ₹
            </Text>
            {isPriceFilterActive && <View style={styles.activeDot} />}
          </TouchableOpacity>
        </View>

        {/* Expandable Price Range Filter Drawer */}
        {showPriceFilter && (
          <View style={styles.priceFilterDrawer}>
            <View style={styles.priceFilterHeader}>
              <Text style={styles.priceFilterTitle}>PRICE RANGE (₹)</Text>
              {isPriceFilterActive && (
                <TouchableOpacity onPress={handleResetPriceFilter}>
                  <Text style={styles.priceFilterResetText}>Reset Price</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.priceInputRow}>
              <View style={styles.priceInputBox}>
                <Text style={styles.priceInputPrefix}>Min ₹</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="0"
                  placeholderTextColor="#B8A898"
                  keyboardType="numeric"
                  value={minPrice}
                  onChangeText={setMinPrice}
                />
              </View>

              <Text style={styles.priceDash}>—</Text>

              <View style={styles.priceInputBox}>
                <Text style={styles.priceInputPrefix}>Max ₹</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="50,000"
                  placeholderTextColor="#B8A898"
                  keyboardType="numeric"
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                />
              </View>
            </View>

            {/* Quick Price Preset Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetStrip}>
              <TouchableOpacity
                style={styles.presetChip}
                onPress={() => handlePricePreset('0', '5000')}
              >
                <Text style={styles.presetChipText}>&lt; ₹5k</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetChip}
                onPress={() => handlePricePreset('5000', '15000')}
              >
                <Text style={styles.presetChipText}>₹5k - ₹15k</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetChip}
                onPress={() => handlePricePreset('15000', '30000')}
              >
                <Text style={styles.presetChipText}>₹15k - ₹30k</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetChip}
                onPress={() => handlePricePreset('30000', '')}
              >
                <Text style={styles.presetChipText}>&gt; ₹30k</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {/* Horizontal Category Chips + '+' Add Button */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsContainer}
        >
          {/* Add Garment Type '+' Button */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              setNewTypeName('');
              setAddTypeError('');
              setIsAddTypeModalOpen(true);
            }}
            style={styles.addTypeChipButton}
          >
            <Ionicons name="add" size={16} color="#5C4A38" />
            <Text style={styles.addTypeChipText}>Add Type</Text>
          </TouchableOpacity>

          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            const isCustom = customGarmentTypes.includes(cat);
            return (
              <TouchableOpacity
                key={cat}
                activeOpacity={0.8}
                onPress={() => setSelectedCategory(cat)}
                onLongPress={() => {
                  if (isCustom) {
                    handlePromptDeleteCustomType(cat);
                  }
                }}
                style={[
                  styles.chipButton,
                  isSelected ? styles.chipSelected : styles.chipUnselected,
                  isCustom && !isSelected && styles.chipCustom,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: isSelected ? '#F8F3EE' : isCustom ? '#3D2E20' : '#5C4A38' },
                  ]}
                >
                  {cat}
                </Text>
                {isCustom && isSelected && (
                  <TouchableOpacity
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={() => handlePromptDeleteCustomType(cat)}
                    style={styles.customChipDeleteIcon}
                  >
                    <Ionicons name="close-circle" size={13} color="rgba(255,255,255,0.85)" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Results summary bar when filters are applied */}
        {isAnyFilterActive && (
          <View style={styles.filterSummaryRow}>
            <Text style={styles.filterSummaryText}>
              Showing <Text style={styles.boldText}>{filteredCards.length}</Text> of {cards.length} items
              {selectedCategory !== 'All' ? ` · ${selectedCategory}` : ''}
              {isPriceFilterActive ? ` · ₹${minPrice || '0'}–₹${maxPrice || '∞'}` : ''}
            </Text>
            <TouchableOpacity onPress={handleResetAllFilters} style={styles.clearAllBtn}>
              <Text style={styles.clearAllBtnText}>Clear All</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Product Cards Grid */}
      <FlatList
        data={displayedCards}
        keyExtractor={(item: ProductCard) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={[styles.gridListPadding, { paddingBottom: bottomContentInset }]}
        renderItem={renderCardGridItem}
        showsVerticalScrollIndicator={false}
        // ── Performance: limit initial/batch render work & virtualize large lists ──
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={true}
        updateCellsBatchingPeriod={30}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="cube-outline" size={44} color="rgba(61, 46, 32, 0.3)" />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptyDesc}>
              {cards.length > 0
                ? 'Try adjusting search keywords, category, or price range filters.'
                : 'Workspace has no items cataloged. Tap SCAN below to add tags!'}
            </Text>
            {isAnyFilterActive && (
              <TouchableOpacity style={styles.scanFirstBtn} onPress={handleResetAllFilters}>
                <Ionicons name="refresh-outline" size={15} color="#F8F3EE" />
                <Text style={styles.scanFirstBtnText}>Reset All Filters</Text>
              </TouchableOpacity>
            )}
            {!isAnyFilterActive && cards.length === 0 && (
              <TouchableOpacity style={styles.scanFirstBtn} onPress={onOpenScanner}>
                <Ionicons name="camera-outline" size={15} color="#F8F3EE" />
                <Text style={styles.scanFirstBtnText}>Scan First Card</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />

      {/* Card Detail Sheet Modal */}
      <Modal visible={!!selectedCard} animationType="slide" transparent={true} onRequestClose={() => setSelectedCard(null)}>
        <View style={styles.modalOverlay}>
          <SafeAreaView style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { fontSize: moderateScale(16) }]} numberOfLines={1}>
                {selectedCard?.title}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedCard(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#5C4A38" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalContentScroll}
              contentContainerStyle={styles.modalContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Product Gallery Photo */}
              {displayImages.length > 0 ? (
                <View style={styles.galleryBox}>
                  <Image
                    source={{ uri: displayImages[activePhotoIdx] || displayImages[0] }}
                    style={[styles.modalImage, { height: modalImgHeight }]}
                  />
                  {displayImages.length > 1 && (
                    <View style={styles.thumbnailRow}>
                      {displayImages.map((uri, i) => (
                        <TouchableOpacity
                          key={i}
                          onPress={() => setActivePhotoIdx(i)}
                          style={[
                            styles.thumbBox,
                            activePhotoIdx === i && styles.thumbBoxActive,
                          ]}
                        >
                          <Image source={{ uri }} style={styles.thumbImage} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ) : (
                <View style={[styles.placeholderBox, { height: modalImgHeight, backgroundColor: '#EDE5DA', borderRadius: 14 }]}>
                  <Ionicons name="shirt-outline" size={48} color="rgba(61, 46, 32, 0.3)" />
                </View>
              )}

              {/* Spec Properties Table */}
              <View style={styles.specBox}>
                <View style={styles.specRow}>
                  <Text style={styles.specLabel}>Article / Barcode:</Text>
                  <Text style={styles.specValueBold}>{selectedCard?.barcode || '—'}</Text>
                </View>
                {selectedCard?.designNo ? (
                  <View style={styles.specRow}>
                    <Text style={styles.specLabel}>Design No:</Text>
                    <Text style={styles.specValue}>{selectedCard.designNo}</Text>
                  </View>
                ) : null}
                {selectedCard?.vendorNumber ? (
                  <View style={styles.specRow}>
                    <Text style={styles.specLabel}>Vendor No:</Text>
                    <Text style={styles.specValue}>{selectedCard.vendorNumber}</Text>
                  </View>
                ) : null}
                {selectedCard?.color ? (
                  <View style={styles.specRow}>
                    <Text style={styles.specLabel}>Colour:</Text>
                    <Text style={styles.specValue}>{selectedCard.color}</Text>
                  </View>
                ) : null}
                {selectedCard?.size ? (
                  <View style={styles.specRow}>
                    <Text style={styles.specLabel}>Size:</Text>
                    <Text style={styles.specValue}>{selectedCard.size}</Text>
                  </View>
                ) : null}
                <View style={styles.specRow}>
                  <Text style={styles.specLabel}>Garment Type:</Text>
                  <Text style={styles.specValue}>{selectedCard?.productType || selectedCard?.category || 'Saree'}</Text>
                </View>
                <View style={styles.specRow}>
                  <Text style={styles.specLabel}>Stitch Status:</Text>
                  <Text style={styles.specValue}>{selectedCard?.stitchStatus || 'READYMADE'}</Text>
                </View>
                <View style={[styles.specRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.specLabel}>Price:</Text>
                  <Text style={[styles.specValueBold, { color: '#16A34A', fontSize: 13 }]}>
                    {selectedCard?.currency || '₹'} {selectedCard?.price}
                  </Text>
                </View>
              </View>

              {/* Action Buttons */}
              {onEditCard && (
                <TouchableOpacity
                  style={styles.editBtn}
                  onPress={() => {
                    if (selectedCard) {
                      const c = selectedCard;
                      setSelectedCard(null);
                      onEditCard(c);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="create-outline" size={16} color="#0F172A" />
                  <Text style={styles.editBtnText}>EDIT PRODUCT</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.shareBtn}
                onPress={() => {
                  if (selectedCard) {
                    if (!hasCardImage(selectedCard)) {
                      Alert.alert('No Photos Attached', 'Only products with photos can be shared as PDF catalog.');
                      return;
                    }
                    sharePdfCatalog([selectedCard], true);
                  }
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="share-social-outline" size={16} color="#F8F3EE" />
                <Text style={styles.shareBtnText}>Share PDF Spec Sheet</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => {
                  if (selectedCard) {
                    const c = selectedCard;
                    setSelectedCard(null);
                    onDeleteCard(c.id);
                  }
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={15} color="#DC2626" />
                <Text style={styles.deleteBtnText}>Delete from Inventory</Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Add Custom Garment Type Modal */}
      <Modal
        visible={isAddTypeModalOpen}
        animationType="fade"
        transparent={true}
        onRequestClose={() => {
          setIsAddTypeModalOpen(false);
          setNewTypeName('');
          setAddTypeError('');
        }}
      >
        <View style={styles.addTypeModalOverlay}>
          <View style={styles.addTypeModalCard}>
            {/* Modal Header */}
            <View style={styles.addTypeModalHeader}>
              <View style={styles.addTypeHeaderLeft}>
                <View style={styles.addTypeIconCircle}>
                  <Ionicons name="shirt-outline" size={18} color="#5C4A38" />
                </View>
                <View>
                  <Text style={styles.addTypeModalTitle}>Add Garment Type</Text>
                  <Text style={styles.addTypeModalSubtitle}>Create a new filter & category tag</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsAddTypeModalOpen(false);
                  setNewTypeName('');
                  setAddTypeError('');
                }}
                style={styles.addTypeCloseBtn}
              >
                <Ionicons name="close" size={20} color="#5C4A38" />
              </TouchableOpacity>
            </View>

            {/* Input Field */}
            <View style={styles.addTypeInputGroup}>
              <Text style={styles.addTypeInputLabel}>GARMENT TYPE NAME *</Text>
              <View style={styles.addTypeInputWrapper}>
                <TextInput
                  style={styles.addTypeInput}
                  placeholder="e.g. Kurti, Anarkali, Sherwani..."
                  placeholderTextColor="#B8A898"
                  value={newTypeName}
                  onChangeText={(text: string) => {
                    setNewTypeName(text);
                    if (addTypeError) setAddTypeError('');
                  }}
                  autoFocus={true}
                  onSubmitEditing={() => handleAddCustomType()}
                  returnKeyType="done"
                />
                {newTypeName ? (
                  <TouchableOpacity onPress={() => setNewTypeName('')}>
                    <Ionicons name="close-circle" size={16} color="#B8A898" />
                  </TouchableOpacity>
                ) : null}
              </View>
              {addTypeError ? <Text style={styles.addTypeErrorText}>{addTypeError}</Text> : null}
            </View>

            {/* Popular Suggestions Strip */}
            <View style={styles.suggestionsSection}>
              <Text style={styles.suggestionsLabel}>QUICK SUGGESTIONS</Text>
              <View style={styles.suggestionsWrap}>
                {POPULAR_SUGGESTIONS.filter(
                  (s) => !categories.some((c) => c.toLowerCase() === s.toLowerCase())
                ).slice(0, 8).map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={styles.suggestionChip}
                    onPress={() => handleAddCustomType(item)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="add" size={12} color="#5C4A38" />
                    <Text style={styles.suggestionChipText}>{item}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Custom types management list if any exist */}
            {customGarmentTypes.length > 0 && (
              <View style={styles.customListSection}>
                <Text style={styles.customListLabel}>CUSTOM TYPES ({customGarmentTypes.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.customListScroll}>
                  {customGarmentTypes.map((ctype) => (
                    <View key={ctype} style={styles.customTypeItemBadge}>
                      <Text style={styles.customTypeItemText}>{ctype}</Text>
                      <TouchableOpacity
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        onPress={() => handlePromptDeleteCustomType(ctype)}
                        style={styles.customTypeDeleteBtn}
                      >
                        <Ionicons name="trash-outline" size={12} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.addTypeActionRow}>
              <TouchableOpacity
                style={styles.addTypeCancelBtn}
                onPress={() => {
                  setIsAddTypeModalOpen(false);
                  setNewTypeName('');
                  setAddTypeError('');
                }}
              >
                <Text style={styles.addTypeCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.addTypeSubmitBtn,
                  !newTypeName.trim() && styles.addTypeSubmitBtnDisabled,
                ]}
                onPress={() => handleAddCustomType()}
                disabled={!newTypeName.trim() || isSubmittingType}
                activeOpacity={0.8}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                <Text style={styles.addTypeSubmitBtnText}>Add & Filter</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Multi-Select Action Bar */}
      {isMultiSelectMode && (
        <View style={[styles.selectionBarFloating, { bottom: bottomContentInset + 10 }]}>
          <View style={styles.selectionBarInner}>
            {/* Dismiss button & count */}
            <View style={styles.selectionLeftInfo}>
              <TouchableOpacity
                onPress={handleExitMultiSelect}
                style={styles.selectionDismissBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={17} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.selectionCountLabel}>
                {selectedCardIds.size} <Text style={styles.selectionCountSubLabel}>selected</Text>
              </Text>
            </View>

            {/* Actions: Select All, Share, Delete */}
            <View style={styles.selectionRightActions}>
              <TouchableOpacity
                style={styles.selectionActionButton}
                onPress={handleToggleSelectAll}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isAllFilteredSelected ? 'checkbox' : 'square-outline'}
                  size={15}
                  color="#CBD5E1"
                />
                <Text style={styles.selectionActionLabel}>
                  {isAllFilteredSelected ? 'None' : 'All'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.selectionActionButton}
                onPress={handleShareSelected}
                activeOpacity={0.7}
              >
                <Ionicons name="share-social-outline" size={15} color="#38BDF8" />
                <Text style={[styles.selectionActionLabel, { color: '#38BDF8' }]}>Share PDF</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.selectionActionButton, styles.selectionDeleteActionButton]}
                onPress={handleDeleteSelected}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={15} color="#FFFFFF" />
                <Text style={[styles.selectionActionLabel, { color: '#FFFFFF' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EDE5DA',
  },
  filtersBox: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#F8F3EE',
    borderBottomWidth: 1,
    borderColor: '#C9B9A8',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#3D2E20',
    fontWeight: '600',
  },
  priceFilterToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
    position: 'relative',
  },
  priceFilterToggleBtnActive: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  priceFilterToggleBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#5C4A38',
  },
  priceFilterToggleBtnTextActive: {
    color: '#F8F3EE',
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
    marginLeft: 2,
  },
  priceFilterDrawer: {
    backgroundColor: '#F8F3EE',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    gap: 8,
  },
  priceFilterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceFilterTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.7)',
    letterSpacing: 0.5,
  },
  priceFilterResetText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  priceInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  priceInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EDE5DA',
    borderRadius: 8,
    paddingHorizontal: 8,
    height: 34,
    borderWidth: 1,
    borderColor: '#C9B9A8',
  },
  priceInputPrefix: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5C4A38',
    marginRight: 4,
  },
  priceInput: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#3D2E20',
    paddingVertical: 2,
  },
  priceDash: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B8A898',
  },
  presetStrip: {
    flexDirection: 'row',
  },
  presetChip: {
    backgroundColor: '#DDD0C2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
  },
  presetChipText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#5C4A38',
  },
  chipsContainer: {
    gap: 6,
  },
  chipButton: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipSelected: {
    backgroundColor: '#5C4A38',
    borderColor: '#5C4A38',
  },
  chipUnselected: {
    backgroundColor: '#EDE5DA',
    borderColor: '#C9B9A8',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  filterSummaryText: {
    fontSize: 10.5,
    color: 'rgba(61, 46, 32, 0.7)',
    flex: 1,
  },
  boldText: {
    fontWeight: '800',
    color: '#5C4A38',
  },
  clearAllBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  clearAllBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  gridListPadding: {
    padding: 12,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  gridCard: {
    backgroundColor: '#F8F3EE',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#EDE5DA',
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  placeholderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRowTop: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  categoryBadge: {
    backgroundColor: '#DDD0C2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 70,
  },
  categoryBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#5C4A38',
    textTransform: 'uppercase',
  },
  cardTypeBadge: {
    backgroundColor: '#EC4899',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 2,
  },
  cardTypeBadgeText: {
    fontSize: 7.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  priceOverlayBanner: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(248, 243, 238, 0.95)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priceOverlayText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#5C4A38',
  },
  photosCountBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(61, 46, 32, 0.85)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  photosCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '800',
  },
  pcHostedBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(22, 163, 74, 0.9)',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardMetadata: {
    padding: 8,
    gap: 3,
  },
  cardTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  cardInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  cardArtNoText: {
    fontSize: 9.5,
    color: '#7D6450',
    fontWeight: '600',
    flexShrink: 1,
  },
  cardInfoValue: {
    color: '#5C4A38',
    fontWeight: '800',
  },
  cardDesignBadge: {
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  cardDesignBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  cardTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 1,
  },
  cardVendorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  cardVendorText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#5C4A38',
  },
  cardPillBadge: {
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  cardPillText: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#5C4A38',
  },
  cardSizeBadge: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  cardSizeText: {
    color: '#047857',
    fontWeight: '800',
  },
  cardSubText: {
    fontSize: 9.5,
    color: 'rgba(61, 46, 32, 0.6)',
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#5C4A38',
  },
  emptyDesc: {
    fontSize: 11.5,
    color: 'rgba(61, 46, 32, 0.6)',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  scanFirstBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#5C4A38',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 8,
  },
  scanFirstBtnText: {
    color: '#F8F3EE',
    fontSize: 11.5,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#F8F3EE',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '86%',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EDE5DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontWeight: '900',
    color: '#5C4A38',
    flex: 1,
  },
  modalContentScroll: {
    flexGrow: 0,
  },
  modalContent: {
    gap: 10,
    paddingBottom: 20,
  },
  galleryBox: {
    gap: 6,
    marginBottom: 8,
  },
  modalImage: {
    width: '100%',
    borderRadius: 14,
    resizeMode: 'contain',
    backgroundColor: '#3D2E20',
  },
  thumbnailRow: {
    flexDirection: 'row',
    gap: 6,
  },
  thumbBox: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbBoxActive: {
    borderColor: '#5C4A38',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  specBox: {
    backgroundColor: '#EDE5DA',
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderColor: 'rgba(201, 185, 168, 0.4)',
    gap: 8,
  },
  specLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(61, 46, 32, 0.65)',
    flexShrink: 0,
  },
  specValue: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C4A38',
    flex: 1,
    textAlign: 'right',
  },
  specValueBold: {
    fontSize: 12,
    fontWeight: '900',
    color: '#5C4A38',
    flex: 1,
    textAlign: 'right',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F59E0B',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 10,
    elevation: 3,
  },
  editBtnText: {
    color: '#3D2E20',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#5C4A38',
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareBtnText: {
    color: '#F8F3EE',
    fontSize: 11.5,
    fontWeight: '800',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
  },
  deleteBtnText: {
    color: '#DC2626',
    fontSize: 11.5,
    fontWeight: '700',
  },
  // Add Garment Type Chip & Custom styles
  addTypeChipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#5C4A38',
    backgroundColor: '#EDE5DA',
  },
  addTypeChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#5C4A38',
  },
  chipCustom: {
    backgroundColor: '#EDE5DA',
    borderColor: '#C9B9A8',
  },
  customChipDeleteIcon: {
    marginLeft: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Add Garment Type Modal Styles
  addTypeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(61, 46, 32, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  addTypeModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#F8F3EE',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  addTypeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  addTypeHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  addTypeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EDE5DA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addTypeModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#5C4A38',
  },
  addTypeModalSubtitle: {
    fontSize: 11,
    color: '#7D6450',
    fontWeight: '500',
  },
  addTypeCloseBtn: {
    padding: 4,
  },
  addTypeInputGroup: {
    marginBottom: 14,
  },
  addTypeInputLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.7)',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  addTypeInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C9B9A8',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  addTypeInput: {
    flex: 1,
    fontSize: 14,
    color: '#3D2E20',
    fontWeight: '600',
  },
  addTypeErrorText: {
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 4,
  },
  suggestionsSection: {
    marginBottom: 14,
  },
  suggestionsLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.65)',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  suggestionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  suggestionChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C4A38',
  },
  customListSection: {
    marginBottom: 14,
  },
  customListLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: 'rgba(61, 46, 32, 0.65)',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  customListScroll: {
    flexDirection: 'row',
  },
  customTypeItemBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDE5DA',
    borderWidth: 1,
    borderColor: '#C9B9A8',
    paddingLeft: 9,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
  },
  customTypeItemText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C4A38',
  },
  customTypeDeleteBtn: {
    padding: 2,
  },
  addTypeActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  addTypeCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C9B9A8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDE5DA',
  },
  addTypeCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5C4A38',
  },
  addTypeSubmitBtn: {
    flex: 1.4,
    flexDirection: 'row',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#5C4A38',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#5C4A38',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  addTypeSubmitBtnDisabled: {
    opacity: 0.5,
  },
  addTypeSubmitBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#F8F3EE',
  },
  // Multi-select styles
  gridCardSelected: {
    borderColor: '#5C4A38',
    borderWidth: 2,
    shadowColor: '#5C4A38',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
  },
  multiSelectCheckBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  multiSelectCheckActive: {
    backgroundColor: '#5C4A38',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  multiSelectCheckInactive: {
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  selectionBarFloating: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 99,
  },
  selectionBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#5C4A38',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  selectionLeftInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectionDismissBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionCountLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  selectionCountSubLabel: {
    color: '#DDD0C2',
    fontSize: 11,
    fontWeight: '600',
  },
  selectionRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectionActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  selectionActionLabel: {
    color: '#F8F3EE',
    fontSize: 11,
    fontWeight: '700',
  },
  selectionDeleteActionButton: {
    backgroundColor: '#DC2626',
  },
  // Catalogue-imported card badges
  catalogLockBadge: {
    position: 'absolute',
    bottom: 26,
    left: 6,
    backgroundColor: '#7D6450',
    borderRadius: 6,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  noPhotoBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: '#DC2626',
    borderRadius: 6,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
