import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { AssetPackProgress } from '@molk/assets';
import { COLORS, toFa } from '@molk/theme';
import { t } from '@molk/i18n';

interface Props {
  progress: AssetPackProgress;
  heroUrl?: string;
  onContinueOffline?: () => void;
}

export const AssetLoaderOverlay: React.FC<Props> = ({ progress, heroUrl, onContinueOffline }) => {
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        {heroUrl ? (
          <Image source={{ uri: heroUrl }} style={styles.heroImg} resizeMode="cover" />
        ) : (
          <View style={styles.emblemBox}>
            <Text style={styles.emblem}>☀️</Text>
          </View>
        )}
        <Text style={styles.title}>{t('ui.loader.title')}</Text>
        <Text style={styles.sub}>{t('ui.loader.subtitle')}</Text>

        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${progress.percent}%` as unknown as number }]} />
        </View>
        <Text style={styles.meta}>
          {progress.offlineFallback
            ? progress.currentFile
            : t('ui.loader.progressMeta', {
                percent: toFa(progress.percent),
                loaded: toFa(progress.loaded),
                total: toFa(progress.total),
                file: progress.currentFile
              })}
        </Text>

        {onContinueOffline && (
          <Pressable style={styles.skipBtn} onPress={onContinueOffline}>
            <Text style={styles.skipText}>{t('ui.loader.enterNow')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 540,
    backgroundColor: COLORS.obsidian,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.lapisDeep,
    borderWidth: 2,
    borderColor: COLORS.gold,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 12
  },
  heroImg: {
    width: 140,
    height: 180,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gold
  },
  emblemBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(212, 168, 67, 0.16)',
    borderWidth: 2,
    borderColor: COLORS.gold,
    justifyContent: 'center',
    alignItems: 'center'
  },
  emblem: { fontSize: 34 },
  title: { color: COLORS.goldBright, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  sub: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center' },
  barTrack: {
    width: '100%',
    height: 10,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden'
  },
  barFill: {
    height: '100%',
    backgroundColor: COLORS.gold
  },
  meta: { color: COLORS.textLight, fontSize: 11.5, textAlign: 'center' },
  skipBtn: {
    marginTop: 4,
    backgroundColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8
  },
  skipText: { color: COLORS.ink, fontWeight: '800', fontSize: 12.5 }
});
