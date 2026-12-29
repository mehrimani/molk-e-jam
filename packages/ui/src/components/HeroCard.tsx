import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { TokenDef } from '@molk/game-data';
import { HERO_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { COLORS, toFa } from '@molk/theme';
import { t } from '@molk/i18n';

export interface HeroCardProps {
  token: TokenDef;
  index?: number;
  total?: number;
  assetUrls?: Record<string, string>;
  compact?: boolean;
  showFullLore?: boolean;
}

/**
 * Collectible Persian Mythic Hero Card inspired by the user's card layout reference:
 * - Full-bleed vertical hero portrait with Persian gilded Tazhib corner filigree
 * - Custom per-hero colored accent divider ribbon with diamond rosette
 * - Overlapping circular Token Medallion on the ribbon
 * - Matte obsidian lower panel with vertical circular trait badges + Farrah Special Power
 */
export const HeroCard: React.FC<HeroCardProps> = ({
  token,
  index = 0,
  total = 10,
  assetUrls = {},
  compact = false,
  showFullLore = false
}) => {
  const accent = token.color || COLORS.gold;
  const secondary = token.secondaryColor || COLORS.goldLight;
  const heroKey = HERO_ASSET_KEYS[token.id] || token.heroAssetKey;
  const tokenKey = TOKEN_ASSET_KEYS[token.id];
  const heroUrl = heroKey ? assetUrls[heroKey] : undefined;
  const tokenUrl = tokenKey ? assetUrls[tokenKey] : undefined;
  const badges = token.badgeIcons || [token.symbol, '✦'];
  const ratingCount = token.rating || 3;

  return (
    <View
      style={[
        styles.card,
        compact ? styles.cardCompact : styles.cardFull,
        { borderColor: accent }
      ]}
    >
      {/* Inner gilded Persian Tazhib frame */}
      <View style={styles.innerFrame}>
        {/* TOP: Full-bleed Hero Portrait */}
        <View style={[styles.artBox, compact ? styles.artBoxCompact : styles.artBoxFull]}>
          {heroUrl ? (
            <Image source={{ uri: heroUrl }} style={styles.heroImg} resizeMode="cover" />
          ) : (
            <View style={[styles.heroFallback, { borderBottomColor: accent }]}>
              <Text style={styles.fallbackSymbol}>{token.symbol}</Text>
              <Text style={[styles.fallbackName, { color: secondary }]}>{token.heroName}</Text>
            </View>
          )}

          {/* Persian Tazhib Gilded Corner Filigree */}
          <View style={[styles.corner, styles.cornerTL, { borderColor: secondary }]} />
          <View style={[styles.corner, styles.cornerTR, { borderColor: secondary }]} />
          <View style={[styles.corner, styles.cornerBL, { borderColor: secondary }]} />
          <View style={[styles.corner, styles.cornerBR, { borderColor: secondary }]} />

          {/* Top motif crest pill */}
          {token.motifName && (
            <View style={[styles.motifPill, { borderColor: accent }]}>
              <Text style={[styles.motifText, { color: secondary }]}>❖ {token.motifName} ❖</Text>
            </View>
          )}
        </View>

        {/* SIGNATURE ACCENT RIBBON + OVERLAPPING TOKEN MEDALLION */}
        <View style={styles.ribbonWrap}>
          <View style={[styles.ribbonBar, { backgroundColor: accent }]}>
            <View style={[styles.ribbonDiamond, { borderColor: accent, backgroundColor: '#0e1420' }]}>
              <View style={[styles.ribbonDiamondCore, { backgroundColor: secondary }]} />
            </View>
          </View>

          <View style={[styles.medallionOuter, { borderColor: accent }]}>
            <View style={[styles.medallionInner, { borderColor: secondary }]}>
              {tokenUrl ? (
                <Image source={{ uri: tokenUrl }} style={styles.medallionImg} resizeMode="cover" />
              ) : (
                <Text style={styles.medallionSymbol}>{token.symbol}</Text>
              )}
            </View>
          </View>
        </View>

        {/* BOTTOM: Matte Obsidian Hero Info & Power Panel */}
        <View style={styles.body}>
          <View style={styles.bodyColumns}>
            {/* Right side rail (RTL): Vertical Trait Badges beneath Medallion */}
            <View style={styles.badgeRail}>
              {badges.map((icon, idx) => (
                <View key={idx} style={[styles.traitCircle, { borderColor: accent }]}>
                  <Text style={styles.traitIcon}>{icon}</Text>
                </View>
              ))}
            </View>

            {/* Left main content column */}
            <View style={styles.infoCol}>
              <Text style={styles.heroName}>{token.heroName}</Text>
              <View style={styles.roleRow}>
                <Text style={[styles.ratingPips, { color: secondary }]}>
                  {'✦ '.repeat(ratingCount).trim()}
                </Text>
                <Text style={styles.roleSep}>|</Text>
                <Text style={styles.heroTitle}>{token.heroTitle}</Text>
              </View>

              <View style={[styles.powerTag, { borderRightColor: accent }]}>
                <Text style={[styles.powerName, { color: secondary }]}>
                  {t('ui.heroCard.specialPower', { power: token.powerName })}
                </Text>
                <Text style={styles.powerDesc}>{token.powerDesc}</Text>
              </View>

              {showFullLore && (
                <View style={styles.loreBox}>
                  <Text style={styles.loreText}>
                    <Text style={styles.loreLabel}>{t('ui.heroCard.storyLabel')}</Text>
                    {token.heroStory}
                  </Text>
                  <Text style={styles.loreText}>
                    <Text style={styles.loreLabel}>{t('ui.heroCard.whyLabel', { name: token.name })}</Text>
                    {token.whyThisToken}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Micro Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              {t('ui.heroCard.footer', { name: token.name, index: toFa(index + 1), total: toFa(total) })}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 2,
    backgroundColor: '#0e1420',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 }
  },
  cardFull: {
    width: '100%',
    maxWidth: 340
  },
  cardCompact: {
    width: 265
  },
  innerFrame: {
    borderWidth: 1,
    borderColor: 'rgba(212, 168, 67, 0.35)',
    borderRadius: 14,
    overflow: 'hidden'
  },
  artBox: {
    width: '100%',
    backgroundColor: '#132036',
    position: 'relative',
    overflow: 'hidden'
  },
  artBoxFull: {
    height: 235
  },
  artBoxCompact: {
    height: 185
  },
  heroImg: {
    width: '100%',
    height: '100%'
  },
  heroFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#12223a'
  },
  fallbackSymbol: {
    fontSize: 52,
    marginBottom: 6
  },
  fallbackName: {
    fontSize: 16,
    fontWeight: '900'
  },
  corner: {
    position: 'absolute',
    width: 14,
    height: 14,
    opacity: 0.85
  },
  cornerTL: {
    top: 7,
    left: 7,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 3
  },
  cornerTR: {
    top: 7,
    right: 7,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 3
  },
  cornerBL: {
    bottom: 14,
    left: 7,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 3
  },
  cornerBR: {
    bottom: 14,
    right: 7,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 3
  },
  motifPill: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(9, 17, 30, 0.82)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2
  },
  motifText: {
    fontSize: 9.5,
    fontWeight: '800'
  },
  ribbonWrap: {
    position: 'relative',
    height: 10,
    justifyContent: 'center',
    zIndex: 10
  },
  ribbonBar: {
    height: 7,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center'
  },
  ribbonDiamond: {
    width: 16,
    height: 16,
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
    alignItems: 'center',
    justifyContent: 'center'
  },
  ribbonDiamondCore: {
    width: 6,
    height: 6
  },
  medallionOuter: {
    position: 'absolute',
    right: 12,
    top: -27,
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    backgroundColor: '#0e1420',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2
  },
  medallionInner: {
    width: '100%',
    height: '100%',
    borderRadius: 25,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#162235',
    alignItems: 'center',
    justifyContent: 'center'
  },
  medallionImg: {
    width: '100%',
    height: '100%'
  },
  medallionSymbol: {
    fontSize: 24
  },
  body: {
    backgroundColor: '#101622',
    paddingTop: 14,
    paddingHorizontal: 12,
    paddingBottom: 10
  },
  bodyColumns: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start'
  },
  badgeRail: {
    width: 56,
    alignItems: 'center',
    paddingTop: 22,
    gap: 8
  },
  traitCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.8,
    backgroundColor: '#0a101b',
    alignItems: 'center',
    justifyContent: 'center'
  },
  traitIcon: {
    fontSize: 15
  },
  infoCol: {
    flex: 1
  },
  heroName: {
    color: COLORS.textLight,
    fontSize: 17,
    fontWeight: '900'
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    marginBottom: 8,
    flexWrap: 'wrap'
  },
  ratingPips: {
    fontSize: 10,
    fontWeight: '800'
  },
  roleSep: {
    color: 'rgba(212, 168, 67, 0.45)',
    fontSize: 10
  },
  heroTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700'
  },
  powerTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRightWidth: 3,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 8
  },
  powerName: {
    fontSize: 11.5,
    fontWeight: '900',
    marginBottom: 2
  },
  powerDesc: {
    color: COLORS.textLight,
    fontSize: 11,
    lineHeight: 17
  },
  loreBox: {
    marginTop: 8,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: 'rgba(212, 168, 67, 0.2)',
    gap: 4
  },
  loreLabel: {
    color: COLORS.goldLight,
    fontWeight: '800'
  },
  loreText: {
    color: '#cbd5e1',
    fontSize: 10.2,
    lineHeight: 16
  },
  footer: {
    marginTop: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(212, 168, 67, 0.25)',
    alignItems: 'center'
  },
  footerText: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '700'
  }
});
