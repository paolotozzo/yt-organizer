import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View, type AlertButton } from 'react-native';

import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

type ShownAlert = {
  title: string;
  message?: string;
  buttons: AlertButton[];
};

/** The alerts waiting to be answered; the first one is on screen. */
let shownAlerts: readonly ShownAlert[] = [];
const listeners = new Set<() => void>();

function setShownAlerts(nextAlerts: readonly ShownAlert[]) {
  shownAlerts = nextAlerts;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The web app's own alert, with the buttons of React Native's Alert.alert, which does nothing
 * on the web. AppAlertHost, mounted once at the root, draws it.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  setShownAlerts([...shownAlerts, { title, message, buttons: buttons ?? [] }]);
}

/** Draws the alert that is waiting, as a small dialog in the middle of the window. */
export function AppAlertHost() {
  const { t } = useTranslation();
  const alert = useSyncExternalStore(
    subscribe,
    () => shownAlerts[0],
    () => undefined,
  );

  if (!alert) {
    return null;
  }

  const buttons: AlertButton[] =
    alert.buttons.length > 0 ? alert.buttons : [{ text: t('common.gotIt') }];
  const cancelButton = buttons.find((button) => button.style === 'cancel');

  function answer(button: AlertButton | undefined) {
    setShownAlerts(shownAlerts.slice(1));
    button?.onPress?.();
  }

  return (
    // Escape answers as Cancel does, or just closes an alert that only informs.
    <Modal visible transparent animationType="fade" onRequestClose={() => answer(cancelButton)}>
      <View style={styles.container}>
        <View style={styles.scrim} />
        <View style={styles.dialog} role="alertdialog" aria-label={alert.title}>
          <Text style={styles.title} accessibilityRole="header">
            {alert.title}
          </Text>
          {alert.message ? <Text style={styles.message}>{alert.message}</Text> : null}
          <View style={styles.buttons}>
            {buttons.map((button, index) => (
              <Pressable
                key={index}
                accessibilityRole="button"
                onPress={() => answer(button)}
                style={(state) => [
                  styles.button,
                  button.style === 'cancel'
                    ? styles.cancelButton
                    : button.style === 'destructive'
                      ? styles.destructiveButton
                      : styles.defaultButton,
                  (isHovered(state) || state.pressed) && styles.hoveredButton,
                ]}
              >
                <Text
                  style={[
                    styles.buttonLabel,
                    button.style === 'cancel' ? styles.cancelLabel : styles.actionLabel,
                  ]}
                >
                  {button.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.large,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    gap: spacing.small,
    padding: spacing.large,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  message: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.small,
    marginTop: spacing.medium,
  },
  button: {
    minHeight: 40,
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.medium,
    borderRadius: 10,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  defaultButton: {
    backgroundColor: colors.accent,
  },
  destructiveButton: {
    backgroundColor: colors.danger,
  },
  hoveredButton: {
    opacity: 0.85,
  },
  buttonLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  cancelLabel: {
    color: colors.textPrimary,
  },
  actionLabel: {
    color: colors.onAccent,
  },
});
