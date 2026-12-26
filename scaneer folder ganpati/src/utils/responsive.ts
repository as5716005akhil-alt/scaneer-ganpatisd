import { useWindowDimensions, Dimensions, Platform } from 'react-native';

const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

export const getWindowDimensions = () => Dimensions.get('window');

/**
 * Linear scale based on screen width
 */
export const scale = (size: number, customWidth?: number): number => {
  const width = customWidth || Dimensions.get('window').width;
  return (width / BASE_WIDTH) * size;
};

/**
 * Vertical scale based on screen height
 */
export const verticalScale = (size: number, customHeight?: number): number => {
  const height = customHeight || Dimensions.get('window').height;
  return (height / BASE_HEIGHT) * size;
};

/**
 * Moderate scale for font sizes and margins with dampening factor
 */
export const moderateScale = (size: number, factor: number = 0.5, customWidth?: number): number => {
  return Math.round(size + (scale(size, customWidth) - size) * factor);
};

export interface ResponsiveInfo {
  width: number;
  height: number;
  isSmallScreen: boolean;  // e.g. iPhone SE 1st gen, narrow outer screens (< 360px)
  isMediumScreen: boolean; // e.g. iPhone 12/13/14/15/16, Galaxy S series (360-400px)
  isLargeScreen: boolean;  // e.g. iPhone Pro Max / Plus, Galaxy Ultra (> 400px)
  isShortScreen: boolean;  // e.g. iPhone SE, older phones (< 700px height)
  scale: (size: number) => number;
  verticalScale: (size: number) => number;
  moderateScale: (size: number, factor?: number) => number;
  gridCardWidth: number;
  bottomNavPadding: number;
  bottomContentInset: number;
  /** Comfortable padding for touchable elements */
  touchPadV: number;
  touchPadH: number;
  /** Base font scales */
  fontSm: number;
  fontMd: number;
  fontLg: number;
}

export const useResponsive = (): ResponsiveInfo => {
  const { width, height } = useWindowDimensions();

  const isSmallScreen = width < 360;
  const isMediumScreen = width >= 360 && width <= 400;
  const isLargeScreen = width > 400;
  const isShortScreen = height < 700;

  // 2-column grid: 12px padding each side (24px) + 10px gap
  const gridCardWidth = Math.floor((width - 24 - 10) / 2);

  // Nav bar heights: small=60, medium=64, large=68 + bottom safe area
  const navBarHeight = isSmallScreen ? 60 : isLargeScreen ? 68 : 64;
  const safeBottom = Platform.OS === 'ios' ? (isShortScreen ? 10 : 20) : 10;
  const bottomNavPadding = safeBottom;
  // Content must scroll above the floating nav bar + some breathing room
  const bottomContentInset = navBarHeight + safeBottom + 16;

  // Comfortable touch padding scales with screen size
  const touchPadV = isSmallScreen ? 10 : isLargeScreen ? 14 : 12;
  const touchPadH = isSmallScreen ? 12 : isLargeScreen ? 18 : 14;

  // Base font sizes that scale with device
  const fontSm = isSmallScreen ? 11 : isLargeScreen ? 13 : 12;
  const fontMd = isSmallScreen ? 13 : isLargeScreen ? 15.5 : 14;
  const fontLg = isSmallScreen ? 15 : isLargeScreen ? 18 : 16;

  return {
    width,
    height,
    isSmallScreen,
    isMediumScreen,
    isLargeScreen,
    isShortScreen,
    scale: (size: number) => (width / BASE_WIDTH) * size,
    verticalScale: (size: number) => (height / BASE_HEIGHT) * size,
    moderateScale: (size: number, factor: number = 0.5) =>
      Math.round(size + ((width / BASE_WIDTH) * size - size) * factor),
    gridCardWidth,
    bottomNavPadding,
    bottomContentInset,
    touchPadV,
    touchPadH,
    fontSm,
    fontMd,
    fontLg,
  };
};
