import type { PropsWithChildren } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

type TvDialogProps = PropsWithChildren<{
  isVisible: boolean;
  title: string;
  onClose: () => void;
}>;

/**
 * A centered dialog for the TV app, in place of the phone's bottom sheets. It opens in its own
 * window, so the remote's focus stays inside it until Back (or a choice) closes it.
 */
export function TvDialog({ isVisible, title, onClose, children }: TvDialogProps) {
  return (
    <Modal visible={isVisible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.scrim,
  },
  panel: {
    width: 480,
    gap: tvSpacing.medium,
    padding: tvSpacing.large,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title + 2,
    fontWeight: '800',
  },
});
