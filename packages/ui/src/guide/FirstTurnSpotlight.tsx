import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, toFa } from '@molk/theme';
import { t } from '@molk/i18n';

const STEP_KEYS = [
  ['ui.spotlight.steps.step1Title', 'ui.spotlight.steps.step1Desc'],
  ['ui.spotlight.steps.step2Title', 'ui.spotlight.steps.step2Desc'],
  ['ui.spotlight.steps.step3Title', 'ui.spotlight.steps.step3Desc'],
  ['ui.spotlight.steps.step4Title', 'ui.spotlight.steps.step4Desc']
] as const;

export const FirstTurnSpotlight: React.FC<{ onDismiss: () => void }> = ({ onDismiss }) => {
  const [idx, setIdx] = useState(0);
  const [titleKey, descKey] = STEP_KEYS[idx];

  return (
    <View style={styles.box}>
      <View style={styles.top}>
        <Text style={styles.badge}>
          {t('ui.spotlight.badge', { current: toFa(idx + 1), total: toFa(STEP_KEYS.length) })}
        </Text>
        <Pressable onPress={onDismiss}>
          <Text style={styles.skip}>{t('ui.spotlight.skip')}</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{t(titleKey)}</Text>
      <Text style={styles.desc}>{t(descKey)}</Text>
      <View style={styles.actions}>
        {idx < STEP_KEYS.length - 1 ? (
          <Pressable style={styles.nextBtn} onPress={() => setIdx(idx + 1)}>
            <Text style={styles.nextText}>{t('ui.spotlight.next')}</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.nextBtn} onPress={onDismiss}>
            <Text style={styles.nextText}>{t('ui.spotlight.start')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    backgroundColor: 'rgba(30, 158, 154, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.turquoise,
    borderRadius: 10,
    padding: 10,
    gap: 6
  },
  top: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  badge: { color: '#7EE8E4', fontSize: 11, fontWeight: '800' },
  skip: { color: COLORS.textMuted, fontSize: 11, textDecorationLine: 'underline' },
  title: { color: COLORS.goldBright, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  desc: { color: COLORS.textLight, fontSize: 11.5, lineHeight: 18, textAlign: 'right' },
  actions: { flexDirection: 'row-reverse', justifyContent: 'flex-end' },
  nextBtn: {
    backgroundColor: COLORS.gold,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 5
  },
  nextText: { color: COLORS.ink, fontSize: 11.5, fontWeight: '800' }
});
