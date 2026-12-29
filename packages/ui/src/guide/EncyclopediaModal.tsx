import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COLOR_GROUPS, TILES, TOKENS } from '@molk/game-data';
import { TILE_ASSET_KEYS } from '@molk/assets';
import { COLORS, toFa } from '@molk/theme';
import { HeroCard } from '../components/HeroCard.tsx';

interface Props {
  visible: boolean;
  onClose: () => void;
  assetUrls?: Record<string, string>;
}

type TabKey = 'heroes' | 'atlas' | 'duel' | 'turn' | 'victory';

const TILE_TYPE_LABELS: Record<string, string> = {
  go: 'گوشهٔ آغاز',
  property: 'سرزمین',
  railroad: 'راهِ شاهی',
  utility: 'منبعِ ایزدی',
  chance: 'پیکِ سروش',
  chest: 'گنج‌نامه و داد',
  tax: 'خراج و نذر',
  jail: 'گوشهٔ اسارت',
  free: 'گوشهٔ آرامش',
  go_jail: 'گوشهٔ کمینگاه'
};

export const EncyclopediaModal: React.FC<Props> = ({ visible, onClose, assetUrls = {} }) => {
  const [tab, setTab] = useState<TabKey>('heroes');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>📖 آموزشگاه و اطلس کامل «مُلکِ جَم»</Text>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeText}>بستن</Text>
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {(
              [
                ['heroes', '👑 ۱۰ قهرمان و کارت‌ها'],
                ['atlas', '🗺️ اطلس ۴۰ خانه'],
                ['duel', '⚔️ رَزم و هفت‌خوان'],
                ['turn', '🎲 چرخهٔ نوبت'],
                ['victory', '🏆 پیروزی و پیمان']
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
                <Text style={styles.h3}>کارت‌های معرفی ۱۰ قهرمانِ جاودانِ شاهنامه و فَرّهٔ ویژه</Text>
                <Text style={styles.p}>
                  هر قهرمان با مهرهٔ اصیل شاهنامه‌ای خود وارد میدان می‌شود. با هر بار عبور از «درگاهِ نوروز»، هم توکنِ فَرّه و هم فَرّهٔ ویژهٔ مهرهٔ شما دوباره شارژ می‌شوند:
                </Text>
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
                <Text style={styles.h3}>اطلس کامل ۴۰ خانهٔ مُلکِ جَم (معرفی و چرایی انتخاب)</Text>
                <Text style={styles.p}>
                  نقشهٔ بازی مانند سفرنامه‌ای از مرزهای سادهٔ سیستان و سمنگان تا دژهای افسانه‌ای، میدان هفت‌خوان، پایتخت‌های کیانی و سرانجام کوه دماوند و تخت جمشید چیده شده است:
                </Text>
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
                                {group ? group.name : TILE_TYPE_LABELS[tile.type] || tile.type}
                              </Text>
                            </View>
                            {tile.price ? (
                              <Text style={styles.atlasPrice}>{toFa(tile.price)} زر</Text>
                            ) : tile.amount ? (
                              <Text style={styles.atlasPrice}>خراج {toFa(tile.amount)} زر</Text>
                            ) : null}
                          </View>
                          <Text style={styles.atlasLore}>{tile.lore}</Text>
                          {tile.whySelected && (
                            <Text style={styles.atlasWhy}>
                              <Text style={styles.bold}>چرایی انتخاب: </Text>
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
                <Text style={styles.h3}>رَزمِ پهلوانی دقیقاً چگونه اتفاق می‌افتد؟</Text>
                <Text style={styles.p}>
                  هرگاه مهرهٔ شما روی هر خانهٔ غیرامن (به جز درگاهِ نوروز، چاهِ بیژن و خوانِ رستم) دقیقاً هم‌خانه با مهرهٔ رقیب شود، می‌توانید «اعلام رَزم» کنید:
                </Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>حالت ۱ — رَزمِ ۵۰ زری:</Text> روی زمین آزاد یا زمین خودتان/دیگری، برنده ۵۰ زرِ کیانی از بازنده می‌گیرد و ۱ پله در هفت‌خوان صعود می‌کند.
                </Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>حالت ۲ — رَزمِ معافیت از راهداری:</Text> اگر به مالک همان خانه راهداری بدهکارید و خودش آنجاست، روی معافیت رَزم می‌کنید! برد = راهداری ۰ + صعود هفت‌خوان؛ باخت = راهداری + ۲۵ زر تاوان شکست!
                </Text>
                <Text style={styles.bullet}>
                  • <Text style={styles.bold}>نقش توکنِ فَرّه در رَزم:</Text> هر دو پهلوان ۱ تاس می‌ریزند. پیش از ثبت نهایی، هر کس توکنِ فَرّهٔ این دور را هنوز خرج نکرده باشد (حتی مدافع در نوبت حریف!) می‌تواند تاس خودش را یک‌بار بازپرتاب کند.
                </Text>
                <Text style={styles.h3}>مسیر هفت‌خوانِ رستم (۷ پله)</Text>
                <Text style={styles.bullet}>• راه‌های صعود: پیروزی در رَزمِ پهلوانی، ورود به بیشهٔ مازندران، یا ساخت نخستین دژِ شاهی.</Text>
                <Text style={styles.bullet}>• <Text style={styles.bold}>خوان چهارم:</Text> دریافت ۱۰۰ زرِ کیانی + ۱ کارت مصونیت از مالیات.</Text>
                <Text style={styles.bullet}>• <Text style={styles.bold}>خوان هفتم (دیو سپید):</Text> دریافت ۱ «نشانِ فَرّهٔ ایزدی» + ساخت رایگان ۱ کاروانسرا!</Text>
              </>
            )}

            {tab === 'turn' && (
              <>
                <Text style={styles.h3}>۴ گام هر نوبت در مُلکِ جَم</Text>
                <Text style={styles.bullet}>۱. <Text style={styles.bold}>پیش از تاس:</Text> بستن پیمان صلح، معامله، ساخت کاروانسرا/دژ یا فعال‌کردن جامِ جَم و کمانِ آرش.</Text>
                <Text style={styles.bullet}>۲. <Text style={styles.bold}>پرتاب تاس و حرکت:</Text> دو تاس بریزید؛ در صورت تمایل از توکنِ فَرّه (بازپرتاب یک تاس) یا تاختِ رخش (±۱) بهره ببرید. سه جفت پیاپی شما را به چاهِ بیژن می‌برد.</Text>
                <Text style={styles.bullet}>۳. <Text style={styles.bold}>اثر خانهٔ مقصد:</Text> خرید مرزبانی (یا مزایدهٔ اجباری از ۱۰ زر)، پرداخت راهداری، یا کشیدن کارت پیکِ سروش / گنج‌نامه.</Text>
                <Text style={styles.bullet}>۴. <Text style={styles.bold}>رَزمِ پهلوانی و پایان نوبت:</Text> در صورت هم‌خانه‌شدن با رقیب، اعلام رَزم کنید و نوبت را تحویل دهید.</Text>
              </>
            )}

            {tab === 'victory' && (
              <>
                <Text style={styles.h3}>۳ شرط پیروزی در حالت پیشرفته</Text>
                <Text style={styles.bullet}>۱. <Text style={styles.bold}>شهریارِ فَرّهمند (سریع‌ترین راه):</Text> نخستین پهلوانی که ۳ «نشانِ فَرّهٔ ایزدی» (از ساخت دژ شاهی یا خوان هفتم) جمع کند بی‌درنگ برنده است.</Text>
                <Text style={styles.bullet}>۲. <Text style={styles.bold}>پایان ۱۲ چرخهٔ سپهرِ کیانی:</Text> محاسبهٔ ثروت کل (نقد + املاک + ابنیه + ۳۰۰ زر به ازای هر نشان فَرّه).</Text>
                <Text style={styles.bullet}>۳. <Text style={styles.bold}>سلطهٔ کامل:</Text> ورشکستگی تمام رقبای دیگر.</Text>
                <Text style={styles.h3}>درفشِ صلح و پیمان</Text>
                <Text style={styles.p}>
                  دو پهلوان می‌توانند به مدت ۳ دور پیمان صلح ببندند تا از یکدیگر راهداری نگیرند. شکستن پیمان پیش از موعد ۱۰۰ زر جریمه به خزانه دارد.
                </Text>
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
