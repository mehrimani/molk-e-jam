import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { t } from '@molk/i18n';
import { useAppTheme } from '../theme/ThemeProvider';

export interface ModalSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  dismissible?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function ModalSheet({
  visible,
  title,
  onClose,
  dismissible = true,
  children,
  footer
}: ModalSheetProps) {
  const { palette, fontStyle } = useAppTheme();
  const handleClose = dismissible ? onClose : () => undefined;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={[styles.backdrop, { backgroundColor: palette.scrimStrong }]}>
        <Pressable
          style={styles.dismissArea}
          onPress={dismissible ? onClose : undefined}
          disabled={!dismissible}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.lapisDeep, borderColor: palette.cardBorder }
          ]}
        >
          <View style={[styles.handle, { backgroundColor: palette.goldDim }]} />
          <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
            <Text style={[styles.title, { color: palette.goldBright }, fontStyle('900')]}>
              {title}
            </Text>
            {dismissible ? (
              <Pressable
                onPress={onClose}
                style={[styles.closeBtn, { borderColor: palette.cardBorder, backgroundColor: palette.lapisCard }]}
              >
                <Text style={[styles.closeText, { color: palette.textLight }, fontStyle('700')]}>
                  {t('mobile.common.close')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
          {footer ? (
            <View style={[styles.footer, { borderTopColor: palette.cardBorder }]}>{footer}</View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  dismissArea: {
    flex: 1
  },
  sheet: {
    maxHeight: '84%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingBottom: 16
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    marginTop: 8,
    marginBottom: 4
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1
  },
  title: {
    fontSize: 16
  },
  closeBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  closeText: {
    fontSize: 12
  },
  body: {
    padding: 16,
    gap: 12
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8
  }
});
