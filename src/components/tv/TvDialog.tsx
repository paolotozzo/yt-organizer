import type { PropsWithChildren } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvFontSizes, tvSpacing } from '@/theme/tvTheme';

/** Where an anchored dialog's top left corner goes, in window coordinates. */
export type TvDialogAnchor = { left: number; top: number };

/** How wide a dialog opened at an anchor is, so a control can line the menu up with itself. */
export const TV_ANCHORED_DIALOG_WIDTH = 220;

type TvDialogProps = PropsWithChildren<{
  isVisible: boolean;
  title: string;
  onClose: () => void;
  /**
   * Opens the dialog as a small menu at this point, beside the control that opened it, instead
   * of in the middle of the screen.
   */
  anchor?: TvDialogAnchor;
  /** A wider centered dialog, for two columns side by side. */
  isWide?: boolean;
}>;

/**
 * A centered dialog for the TV app, in place of the phone's bottom sheets, or a menu beside the
 * control that opened it. It opens in its own window, so the remote's focus stays inside it until
 * Back (or a choice) closes it.
 */
export function TvDialog({
  isVisible,
  title,
  onClose,
  anchor,
  isWide = false,
  children,
}: TvDialogProps) {
  return (
    <Modal visible={isVisible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, anchor && styles.anchoredBackdrop]}>
        <View
          style={
            anchor ? [styles.anchoredPanel, anchor] : [styles.panel, isWide && styles.widePanel]
          }
        >
          <Text style={anchor ? styles.anchoredTitle : styles.title} accessibilityRole="header">
            {anchor ? title.toUpperCase() : title}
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
  widePanel: {
    width: 720,
  },
  anchoredBackdrop: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  anchoredPanel: {
    position: 'absolute',
    width: TV_ANCHORED_DIALOG_WIDTH,
    gap: tvSpacing.small / 2,
    padding: tvSpacing.small,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  anchoredTitle: {
    paddingHorizontal: tvSpacing.small,
    paddingTop: tvSpacing.small / 2,
    color: colors.textSecondary,
    fontSize: tvFontSizes.caption,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: tvFontSizes.title + 2,
    fontWeight: '800',
  },
});
