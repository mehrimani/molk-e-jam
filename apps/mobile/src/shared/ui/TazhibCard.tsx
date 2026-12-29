import React from 'react';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export interface TazhibCardProps extends ViewProps {
  accentBorder?: boolean;
  compact?: boolean;
  children: React.ReactNode;
}

export function TazhibCard({
  accentBorder = false,
  compact = false,
  style,
  children,
  ...rest
}: TazhibCardProps) {
  const { palette } = useAppTheme();

  const dynamicStyle: ViewStyle = {
    backgroundColor: palette.lapisPanel,
    borderColor: accentBorder ? palette.cardBorderStrong : palette.cardBorder
  };

  return (
    <View style={[styles.base, compact && styles.compact, dynamicStyle, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10
  },
  compact: {
    padding: 10,
    borderRadius: 12,
    gap: 6
  }
});
