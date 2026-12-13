import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';

import { TvFocusGuide } from '@/components/tv/TvFocusGuide';
import { colors } from '@/theme/colors';
import { tvSpacing } from '@/theme/tvTheme';

type TvPlayerSidePanelProps = {
  children: ReactNode;
  /**
   * For a panel with nothing to press in it: OK then closes it too, and this is what a screen
   * reader says for that, e.g. "Close description". Leave it out when the panel has controls, and
   * give one of them the first focus.
   */
  closeLabel?: string;
  onClose: () => void;
};

/**
 * A panel beside the shrunk video, as in YouTube's TV app. Back closes it, and it is the only
 * thing the focus can reach while it is open. It sits beside the video because nothing may
 * be drawn over YouTube's player.
 */
export function TvPlayerSidePanel({ children, closeLabel, onClose }: TvPlayerSidePanelProps) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <TvFocusGuide
      trapFocusUp
      trapFocusDown
      trapFocusLeft
      trapFocusRight
      style={styles.panel}
    >
      {closeLabel ? (
        // Holds the focus, so the remote's up and down reach the panel's own handling.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          hasTVPreferredFocus
          onPress={onClose}
          style={styles.focusHolder}
        />
      ) : null}
      {children}
    </TvFocusGuide>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'stretch',
    gap: tvSpacing.medium,
    width: '34%',
    paddingVertical: tvSpacing.screenVertical,
    paddingRight: tvSpacing.screenHorizontal,
    paddingLeft: tvSpacing.medium,
    backgroundColor: colors.background,
  },
  focusHolder: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
  },
});
