import type { PropsWithChildren } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import { colors, spacing } from '@/theme/colors';
import { useKeyboardHeight } from '@/utils/useKeyboardHeight';
import { useTranslation } from 'react-i18next';

type BottomSheetProps = PropsWithChildren<{
  isVisible: boolean;
  title: string;
  onClose: () => void;
  /** How wide the dialog is in the web app's desktop layout; lists of channels want more room. */
  desktopWidth?: number;
}>;

const DEFAULT_DESKTOP_WIDTH = 440;

/**
 * A dark panel that slides up from the bottom and stays above the keyboard. Tapping outside it
 * closes it. In the web app's desktop layout it is a dialog in the middle of the window instead,
 * with a close button; Escape closes it too.
 */
export function BottomSheet({
  isVisible,
  title,
  onClose,
  desktopWidth = DEFAULT_DESKTOP_WIDTH,
  children,
}: BottomSheetProps) {
  const { t } = useTranslation();
  const safeAreaInsets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const { isDesktop } = useDesktopLayout();
  // The modal draws edge to edge, so Android does not shrink it for the keyboard: lift the
  // sheet ourselves. The keyboard already covers the navigation bar inset when it is open.
  const bottomInset = Math.max(safeAreaInsets.bottom, keyboardHeight);

  if (isDesktop) {
    return (
      <Modal visible={isVisible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={[styles.dialogContainer, { paddingBottom: spacing.large + keyboardHeight }]}>
          <Pressable
            style={styles.scrim}
            // Not a stop for the Tab key: Escape and the close button already close the dialog.
            focusable={false}
            accessibilityLabel={t('common.close')}
            onPress={onClose}
          />
          <View style={[styles.dialog, { maxWidth: desktopWidth }]} role="dialog" aria-label={title}>
            <View style={styles.dialogHeader}>
              <Text style={styles.dialogTitle} numberOfLines={2} accessibilityRole="header">
                {title}
              </Text>
              <IconButton
                iconName="close"
                accessibilityLabel={t('common.close')}
                onPress={onClose}
                style={styles.dialogCloseButton}
              />
            </View>
            {children}
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <Pressable
          style={styles.scrim}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            // A browser page is shorter than the phone's screen: above the keyboard, a sheet with
            // a list in it needs all the height there is.
            Platform.OS === 'web' && keyboardHeight > 0 && styles.sheetAboveKeyboard,
            { paddingBottom: bottomInset + spacing.medium },
          ]}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  sheet: {
    maxHeight: '80%',
    gap: spacing.medium,
    paddingTop: spacing.small,
    paddingHorizontal: spacing.large,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  sheetAboveKeyboard: {
    maxHeight: '96%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorder,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  dialogContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.large,
  },
  dialog: {
    width: '100%',
    maxHeight: '86%',
    gap: spacing.medium,
    padding: spacing.large,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  dialogTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  // Pulled into the dialog's padding, so the cross lines up with the corner, not the text.
  dialogCloseButton: {
    marginVertical: -spacing.small,
    marginRight: -spacing.small,
  },
});
