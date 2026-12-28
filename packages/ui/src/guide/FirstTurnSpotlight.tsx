import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, toFa } from '@molk/theme';

const STEPS = [
  {
    title: '۱. پرتاب تاس و توکنِ فَرّه',
    desc: 'پس از پرتاب تاس، می‌توانید یک‌بار در هر دور «توکنِ فَرّه» را برای بازپرتاب یکی از تاس‌ها خرج کنید — یا آن را برای رَزمِ پهلوانی نگه دارید!'
  },
  {
    title: '۲. رَزمِ پهلوانی و هفت‌خوان',
    desc: 'وقتی روی خانهٔ غیرامن هم‌خانه با رقیب شوید، دکمهٔ «اعلام رَزم» ظاهر می‌شود. پیروزی در رَزم، ۵۰ زر (یا معافیت راهداری) و ۱ پله صعود در هفت‌خوان دارد.'
  },
  {
    title: '۳. فَرّهٔ ویژهٔ ۸ مهره',
    desc: 'هر مهره یک قدرت اختصاصی دارد (مثل نصف‌کردن راهداری با گُرزِ گاوسار یا ۲۴۰ زر نوروزی تاجِ کیانی) که با هر عبور از درگاهِ نوروز دوباره شارژ می‌شود.'
  },
  {
    title: '۴. پیروزی با ۳ نشانِ فَرّهٔ ایزدی',
    desc: 'نخستین پهلوانی که با ساخت دژهای شاهی یا فتح خوان هفتم به ۳ نشان فَرّه برسد، فوراً شهریارِ مُلکِ جَم می‌شود!'
  }
];

export const FirstTurnSpotlight: React.FC<{ onDismiss: () => void }> = ({ onDismiss }) => {
  const [idx, setIdx] = useState(0);
  const current = STEPS[idx];

  return (
    <View style={styles.box}>
      <View style={styles.top}>
        <Text style={styles.badge}>✨ تور سریع نوبت اول ({toFa(idx + 1)}/{toFa(STEPS.length)})</Text>
        <Pressable onPress={onDismiss}>
          <Text style={styles.skip}>رد کردن تور</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{current.title}</Text>
      <Text style={styles.desc}>{current.desc}</Text>
      <View style={styles.actions}>
        {idx < STEPS.length - 1 ? (
          <Pressable style={styles.nextBtn} onPress={() => setIdx(idx + 1)}>
            <Text style={styles.nextText}>نکتهٔ بعدی ⬅️</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.nextBtn} onPress={onDismiss}>
            <Text style={styles.nextText}>شروع نبرد! 🔥</Text>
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
