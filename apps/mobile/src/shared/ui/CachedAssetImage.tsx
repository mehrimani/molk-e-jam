import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
  type ViewStyle
} from 'react-native';
import type { AssetManifest } from '@molk/contracts';
import { ASSET_PACK_BASE_URL } from '@/platform/api';
import {
  getLoadedManifest,
  resolveAssetByKey,
  subscribeManifest
} from '@/platform/assetCache';
import { useAppTheme } from '../theme/ThemeProvider';

export interface CachedAssetImageProps {
  assetKey?: string | null;
  fallbackSymbol?: string;
  symbolSize?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  accessibilityLabel?: string;
  showPlaceholderOrnament?: boolean;
  testID?: string;
  children?: React.ReactNode;
}

type LoadStatus = 'loading' | 'loaded' | 'error';

export function CachedAssetImage({
  assetKey,
  fallbackSymbol,
  symbolSize = 18,
  style,
  imageStyle,
  resizeMode = 'cover',
  accessibilityLabel,
  showPlaceholderOrnament = true,
  testID,
  children
}: CachedAssetImageProps) {
  const { palette } = useAppTheme();
  const [manifest, setManifest] = useState<AssetManifest | null>(() => getLoadedManifest());
  const [resolvedUri, setResolvedUri] = useState<string | null>(null);
  const resolvedUriRef = useRef<string | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');

  useEffect(() => {
    return subscribeManifest((next) => {
      setManifest(next);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const key = assetKey?.trim() ?? '';

    if (!key) {
      resolvedUriRef.current = null;
      setResolvedUri(null);
      setStatus('error');
      return;
    }

    void resolveAssetByKey(ASSET_PACK_BASE_URL, key, manifest).then((result) => {
      if (!active) return;
      if (!result.uri) {
        resolvedUriRef.current = null;
        setResolvedUri(null);
        setStatus('error');
        return;
      }
      if (resolvedUriRef.current !== result.uri) {
        resolvedUriRef.current = result.uri;
        setResolvedUri(result.uri);
        setStatus('loading');
      }
    });

    return () => {
      active = false;
    };
  }, [assetKey, manifest]);

  const showPlaceholder = status !== 'loaded';

  return (
    <View
      testID={testID}
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.container,
        { backgroundColor: palette.lapisDeep, borderColor: palette.cardBorder },
        style
      ]}
    >
      {showPlaceholder ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.placeholder,
            { backgroundColor: palette.lapisPanel }
          ]}
        >
          {showPlaceholderOrnament ? (
            <View style={[styles.diamond, { borderColor: palette.gold }]} />
          ) : null}
          {fallbackSymbol ? (
            <Text style={[styles.symbol, { fontSize: symbolSize, color: palette.goldBright }]}>
              {fallbackSymbol}
            </Text>
          ) : null}
        </View>
      ) : null}

      {resolvedUri && status !== 'error' ? (
        <Image
          source={{ uri: resolvedUri }}
          resizeMode={resizeMode}
          style={[StyleSheet.absoluteFill, status === 'loaded' ? styles.visible : styles.hidden, imageStyle]}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
        />
      ) : null}

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  diamond: {
    position: 'absolute',
    width: '56%',
    height: '56%',
    borderWidth: 1,
    opacity: 0.35,
    transform: [{ rotate: '45deg' }]
  },
  symbol: {
    textAlign: 'center'
  },
  visible: {
    opacity: 1
  },
  hidden: {
    opacity: 0
  }
});
