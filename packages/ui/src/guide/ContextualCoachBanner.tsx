import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GameState } from '@molk/contracts';
import { TILES, TOKENS } from '@molk/game-data';
import { COLORS, toFa } from '@molk/theme';
import { currentPlayer } from '@molk/engine';

interface CoachProps {
  state: GameState;
  enabled: boolean;
  onToggle: () => void;
  onOpenEncyclopedia: () => void;
}

export const ContextualCoachBanner: React.FC<CoachProps> = ({
  state,
  enabled,
  onToggle,
  onOpenEncyclopedia
}) => {
  const player = currentPlayer(state);
  const token = TOKENS.find((t) => t.id === player.tokenId) || TOKENS[0];

  if (!enabled) {
    return (
      <View style={styles.collapsedRow}>
        <Pressable style={styles.smallBtn} onPress={onToggle}>
          <Text style={styles.smallBtnText}>🧭 روشن کردن دستیار لحظه‌ای</Text>
        </Pressable>
        <Pressable style={styles.smallBtn} onPress={onOpenEncyclopedia}>
          <Text style={styles.smallBtnText}>📖 راهنمای کامل نبرد و قوانین</Text>
        </Pressable>
      </View>
    );
  }

  let title = 'دستیار لحظه‌ای نبرد';
  let body = '';

  switch (state.phase) {
    case 'pre_roll':
      title = `نوبت ${player.name} — پیش از پرتاب تاس`;
      body = player.inJail
        ? 'در چاهِ بیژن هستید: می‌توانید ۵۰ زر بپردازید، کارت آزادی/پر سیمرغ بزنید، یا برای جفت‌شدن تاس بیندازید.'
        : `تاس بیندازید! یادآوری فَرّهٔ ویژهٔ شما (${token.name}): ${token.powerDesc}`;
      break;
    case 'dice_decision':
      title = 'لحظهٔ تصمیم تاکتیکی (توکنِ فَرّه / رَخش)';
      body =
        'می‌توانید همین الان حرکت کنید، یا توکنِ فَرّهٔ این دور را برای بازپرتاب یکی از دو تاس خرج کنید. نکته: توکن فَرّه بین حرکت و رَزمِ پهلوانی مشترک است!';
      break;
    case 'landed_unowned': {
      const tile = TILES[player.position];
      title = `سرزمین آزاد: ${tile.name}`;
      body = `اگر مرزبانی را به قیمت ${toFa(tile.price || 0)} زر نگیرید، فوراً «مزایدهٔ عمومی» از ۱۰ زر بین همهٔ پهلوانان آغاز می‌شود.`;
      break;
    }
    case 'rent_decision': {
      const pr = state.pendingRent;
      title = 'تصمیم راهداری / رَزمِ پهلوانی';
      body = pr?.ownerOnTile
        ? `مالک همین‌جا ایستاده است! می‌توانید به جای پرداخت ${toFa(pr.amount)} زر، «رَزمِ پهلوانی» اعلام کنید: اگر ببرید هیچ راهداری نمی‌دهید و ۱ پله در هفت‌خوان بالا می‌روید؛ اگر ببازید راهداری + ۲۵ زر تاوان می‌دهید.`
        : `می‌توانید راهداری (${toFa(pr?.amount || 0)} زر) را بپردازید یا با گُرزِ گاوسار آن را نصف کنید.`;
      break;
    }
    case 'duel_offer':
      title = '⚔️ فرصت رَزمِ پهلوانی!';
      body =
        'هم‌خانه با رقیب شده‌اید! با اعلام رَزم، هر دو ۱ تاس می‌اندازید (و هر کس توکن فَرّهٔ آماده دارد می‌تواند تاسش را بازپرتاب کند). برنده ۵۰ زر و ۱ پله صعود در هفت‌خوان می‌گیرد!';
      break;
    case 'duel_resolve':
      title = '⚔️ نبرد در جریان است — لحظهٔ مصرف توکنِ فَرّه';
      body =
        'نتیجهٔ تاس هر دو پهلوان مشخص شده است! پیش از نهایی‌کردن نبرد، هر یک از دو طرف (حتی مدافع در نوبت حریف) اگر توکنِ فَرّهٔ آماده دارد می‌تواند تاس خود را یک‌بار بازپرتاب کند.';
      break;
    case 'auction':
      title = '🔨 مزایدهٔ عمومی سرزمین';
      body = 'پهلوانان به نوبت حداقل ۱۰ زر بالاتر پیشنهاد می‌دهند یا انصراف می‌دهند تا آخرین پیشنهاد برنده شود.';
      break;
    case 'post_action':
      title = 'پایان گام حرکت — ساخت‌وساز یا پایان نوبت';
      body =
        'اگر تمام املاک یک گروه رنگی را دارید، از دکمهٔ «املاک و ساخت» کاروانسرا یا دژِ شاهی بسازید (ساخت ۳ دژ شاهی = پیروزی فوری با ۳ نشان فَرّهٔ ایزدی!).';
      break;
    default:
      title = 'مُلکِ جَم — حالت پیشرفتهٔ هفت‌خوان';
      body = 'هدف: کسب ۳ نشانِ فَرّهٔ ایزدی (از طریق دژ شاهی یا خوان هفتم) یا بیشترین ثروت در پایان چرخهٔ ۱۲.';
  }

  return (
    <View style={styles.coachBox}>
      <View style={styles.coachHeader}>
        <Text style={styles.coachTitle}>🧭 {title}</Text>
        <View style={styles.coachActions}>
          <Pressable style={styles.smallBtn} onPress={onOpenEncyclopedia}>
            <Text style={styles.smallBtnText}>📖 راهنمای کامل</Text>
          </Pressable>
          <Pressable style={styles.smallBtn} onPress={onToggle}>
            <Text style={styles.smallBtnText}>مخفی</Text>
          </Pressable>
        </View>
      </View>
      <Text style={styles.coachBody}>{body}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  coachBox: {
    backgroundColor: 'rgba(22, 43, 71, 0.94)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    padding: 10,
    gap: 6
  },
  coachHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  coachTitle: {
    color: COLORS.goldBright,
    fontWeight: '800',
    fontSize: 12.5,
    textAlign: 'right'
  },
  coachBody: {
    color: COLORS.textLight,
    fontSize: 11.5,
    lineHeight: 19,
    textAlign: 'right'
  },
  coachActions: {
    flexDirection: 'row-reverse',
    gap: 6
  },
  collapsedRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    justifyContent: 'flex-start'
  },
  smallBtn: {
    backgroundColor: 'rgba(212, 168, 67, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.goldDim,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  smallBtnText: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '700'
  }
});
