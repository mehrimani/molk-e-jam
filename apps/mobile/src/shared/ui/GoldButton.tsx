import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type TextStyle,
  type ViewStyle
} from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export type GoldButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost';

export interface GoldButtonProps {
  label: string;
  onPress: () => void;
  variant?: GoldButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}

export function GoldButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  compact = false,
  style
}: GoldButtonProps) {
  const { palette, fontFamily } = useAppTheme();

  const variantContainer: Record<GoldButtonVariant, ViewStyle> = {
    primary: { backgroundColor: palette.goldBright, borderColor: palette.goldDeep },
    secondary: { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder },
    accent: { backgroundColor: palette.accent, borderColor: palette.accent },
    danger: { backgroundColor: palette.crimson, borderColor: palette.crimsonBright },
    ghost: { backgroundColor: 'transparent', borderColor: palette.cardBorder }
  };

  const variantLabel: Record<GoldButtonVariant, TextStyle> = {
    primary: { color: palette.ink },
    secondary: { color: palette.textLight },
    accent: { color: palette.ctaText },
    danger: { color: palette.textLight },
    ghost: { color: palette.goldBright }
  };

  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        variantContainer[variant],
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'accent' ? palette.ink : palette.goldBright}
        />
      ) : (
        <Text
          style={[
            styles.label,
            compact && styles.labelCompact,
            variantLabel[variant],
            { fontFamily: fontFamily('800') }
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42
  },
  compact: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    minHeight: 34
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.82
  },
  label: {
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  labelCompact: {
    fontSize: 12
  }
});
