import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COLOR_GROUPS, TILES, TOKENS } from '@molk/game-data';
import { TILE_ASSET_KEYS } from '@molk/assets';
import { COLORS, toFa } from '@molk/theme';
import { t, td } from '@molk/i18n';
import { HeroCard } from '../components/HeroCard.tsx';

interface Props {
  visible: boolean;
  onClose: () => void;
  assetUrls?: Record<string, string>;
}

type TabKey = 'heroes' | 'atlas' | 'duel' | 'turn' | 'victory';

const TILE_TYPE_LABEL_KEYS: Record<string, string> = {
  go: 'ui.encyclopedia.tileTypes.go',
  property: 'ui.encyclopedia.tileTypes.property',
  railroad: 'ui.encyclopedia.tileTypes.railroad',
  utility: 'ui.encyclopedia.tileTypes.utility',
  chance: 'ui.encyclopedia.tileTypes.chance',
  chest: 'ui.encyclopedia.tileTypes.chest',
  tax: 'ui.encyclopedia.tileTypes.tax',
  jail: 'ui.encyclopedia.tileTypes.jail',
  free: 'ui.encyclopedia.tileTypes.free',
  go_jail: 'ui.encyclopedia.tileTypes.go_jail'
};

export const EncyclopediaModal: React.FC<Props> = ({ visible, onClose, assetUrls = {} }) => {
  const [tab, setTab] = useState<TabKey>('heroes');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('ui.encyclopedia.title')}</Text>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeText}>{t('ui.encyclopedia.close')}</Text>
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {(
              [
                ['heroes', t('ui.encyclopedia.tabs.heroes')],
                ['atlas', t('ui.encyclopedia.tabs.atlas')],
                ['duel', t('ui.encyclopedia.tabs.duel')],
                ['turn', t('ui.encyclopedia.tabs.turn')],
                ['victory', t('ui.encyclopedia.tabs.victory')]
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <Pressable
                key={key}
                style={[styles.tabBtn, tab === key && styles.tabBtnActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {tab === 'heroes' && (
              <>
                <Text style={styles.h3}>{t('ui.encyclopedia.heroesHeading')}</Text>
                <Text style={styles.p}>{t('ui.encyclopedia.heroesIntro')}</Text>
                <View style={styles.heroGrid}>
                  {TOKENS.map((t, idx) => (
                    <HeroCard
                      key={t.id}
                      token={t}
                      index={idx}
                      total={TOKENS.length}
                      assetUrls={assetUrls}
                      showFullLore
                    />
                  ))}
                </View>
              </>
            )}

            {tab === 'atlas' && (
              <>
                <Text style={styles.h3}>{t('ui.encyclopedia.atlasHeading')}</Text>
                <Text style={styles.p}>{t('ui.encyclopedia.atlasIntro')}</Text>
                <View style={styles.atlasList}>
                  {TILES.map((tile) => {
                    const group = tile.group ? COLOR_GROUPS[tile.group] : null;
                    const artKey = TILE_ASSET_KEYS[tile.id];
                    const artUrl = artKey ? assetUrls[artKey] : undefined;
                    return (
                      <View key={tile.id} style={styles.atlasItem}>
                        <View style={styles.atlasThumbWrap}>
                          {artUrl ? (
                            <Image source={{ uri: artUrl }} style={styles.atlasThumb} resizeMode="cover" />
                          ) : (
                            <View style={styles.atlasThumbFallback}>
                              <Text style={styles.atlasIndex}>{toFa(tile.id)}</Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.atlasBody}>
                          <View style={styles.atlasHead}>
                            <Text style={styles.atlasTitle}>
                              {toFa(tile.id)}. {tile.name}
                            </Text>
                            <View
                              style={[
                                styles.atlasBadge,
                                { backgroundColor: group ? group.color : '#24354e' }
                              ]}
                            >
                              <Text style={[styles.atlasBadgeText, { color: group ? group.textColor : '#f4efe4' }]}>
                                {group ? group.name : TILE_TYPE_LABEL_KEYS[tile.type] ? td(TILE_TYPE_LABEL_KEYS[tile.type]) : tile.type}
                              </Text>
                            </View>
                            {tile.price ? (
                              <Text style={styles.atlasPrice}>{t('ui.encyclopedia.atlasPrice', { price: toFa(tile.price) })}</Text>
                            ) : tile.amount ? (
                              <Text style={styles.atlasPrice}>{t('ui.encyclopedia.atlasTax', { amount: toFa(tile.amount) })}</Text>
                            ) : null}
                          </View>
                          <Text style={styles.atlasLore}>{tile.lore}</Text>
                          {tile.whySelected && (
                            <Text style={styles.atlasWhy}>
                              <Text style={styles.bold}>{t('ui.encyclopedia.atlasWhyLabel')}</Text>
                              {tile.whySelected}
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            {tab === 'duel' && (
              <>
                <Text style={styles.h3}>{t('ui.encyclopedia.duelHeading')}</Text>
                <Text style={styles.p}>{t('ui.encyclopedia.duelIntro')}</Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>{t('ui.encyclopedia.duelMode1Label')}</Text>{t('ui.encyclopedia.duelMode1Text')}
                </Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>{t('ui.encyclopedia.duelMode2Label')}</Text>{t('ui.encyclopedia.duelMode2Text')}
                </Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>{t('ui.encyclopedia.duelFarrahLabel')}</Text>{t('ui.encyclopedia.duelFarrahText')}
                </Text>
                <Text style={styles.h3}>{t('ui.encyclopedia.hkHeading')}</Text>
                <Text style={styles.bullet}>{t('ui.encyclopedia.hkBullet1')}</Text>
                <Text style={styles.bullet}>• <Text style={styles.bold}>{t('ui.encyclopedia.hkBullet2Label')}</Text>{t('ui.encyclopedia.hkBullet2Text')}</Text>
                <Text style={styles.bullet}>• <Text style={styles.bold}>{t('ui.encyclopedia.hkBullet3Label')}</Text>{t('ui.encyclopedia.hkBullet3Text')}</Text>
              </>
            )}

            {tab === 'turn' && (
              <>
                <Text style={styles.h3}>{t('ui.encyclopedia.turnHeading')}</Text>
                <Text style={styles.bullet}>{toFa(1)}. <Text style={styles.bold}>{t('ui.encyclopedia.turn1Label')}</Text>{t('ui.encyclopedia.turn1Text')}</Text>
                <Text style={styles.bullet}>{toFa(2)}. <Text style={styles.bold}>{t('ui.encyclopedia.turn2Label')}</Text>{t('ui.encyclopedia.turn2Text')}</Text>
                <Text style={styles.bullet}>{toFa(3)}. <Text style={styles.bold}>{t('ui.encyclopedia.turn3Label')}</Text>{t('ui.encyclopedia.turn3Text')}</Text>
                <Text style={styles.bullet}>{toFa(4)}. <Text style={styles.bold}>{t('ui.encyclopedia.turn4Label')}</Text>{t('ui.encyclopedia.turn4Text')}</Text>
              </>
            )}

            {tab === 'victory' && (
              <>
                <Text style={styles.h3}>{t('ui.encyclopedia.victoryHeading')}</Text>
                <Text style={styles.bullet}>{toFa(1)}. <Text style={styles.bold}>{t('ui.encyclopedia.victory1Label')}</Text>{t('ui.encyclopedia.victory1Text')}</Text>
                <Text style={styles.bullet}>{toFa(2)}. <Text style={styles.bold}>{t('ui.encyclopedia.victory2Label')}</Text>{t('ui.encyclopedia.victory2Text')}</Text>
                <Text style={styles.bullet}>{toFa(3)}. <Text style={styles.bold}>{t('ui.encyclopedia.victory3Label')}</Text>{t('ui.encyclopedia.victory3Text')}</Text>
                <Text style={styles.h3}>{t('ui.encyclopedia.pactHeading')}</Text>
                <Text style={styles.p}>{t('ui.encyclopedia.pactIntro')}</Text>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 20, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14
  },
  card: {
    width: '100%',
    maxWidth: 880,
    maxHeight: '90%',
    backgroundColor: COLORS.lapisPanel,
    borderWidth: 2,
    borderColor: COLORS.gold,
    borderRadius: 16,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    backgroundColor: COLORS.lapisDeep,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.goldDim
  },
  title: { color: COLORS.goldLight, fontSize: 16, fontWeight: '900' },
  closeBtn: {
    backgroundColor: 'rgba(212, 168, 67, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5
  },
  closeText: { color: COLORS.goldLight, fontSize: 12, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.goldDim,
    backgroundColor: '#0c1626'
  },
  tabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#16243a'
  },
  tabBtnActive: {
    backgroundColor: COLORS.gold
  },
  tabText: { color: COLORS.textLight, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#1b1409', fontWeight: '900' },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 10 },
  h3: { color: COLORS.goldLight, fontSize: 15, fontWeight: '900', marginTop: 4 },
  p: { color: COLORS.textLight, fontSize: 12.5, lineHeight: 20 },
  bullet: { color: COLORS.textLight, fontSize: 12.5, lineHeight: 20, marginBottom: 4 },
  bold: { color: COLORS.goldLight, fontWeight: '800' },
  heroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'center',
    marginTop: 6
  },
  atlasList: {
    gap: 10,
    marginTop: 6
  },
  atlasItem: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#0e1a2d',
    borderWidth: 1,
    borderColor: 'rgba(212, 168, 67, 0.35)',
    borderRadius: 10,
    padding: 10,
    alignItems: 'flex-start'
  },
  atlasThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold
  },
  atlasThumb: { width: '100%', height: '100%' },
  atlasThumbFallback: {
    flex: 1,
    backgroundColor: '#172944',
    alignItems: 'center',
    justifyContent: 'center'
  },
  atlasIndex: { color: COLORS.goldLight, fontSize: 16, fontWeight: '900' },
  atlasBody: { flex: 1, gap: 4 },
  atlasHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6
  },
  atlasTitle: { color: COLORS.goldLight, fontSize: 13.5, fontWeight: '900' },
  atlasBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  atlasBadgeText: { fontSize: 10, fontWeight: '800' },
  atlasPrice: { color: COLORS.turquoise, fontSize: 11.5, fontWeight: '800' },
  atlasLore: { color: COLORS.textLight, fontSize: 11.5, lineHeight: 18 },
  atlasWhy: { color: '#cbd5e1', fontSize: 11, lineHeight: 17 }
});
