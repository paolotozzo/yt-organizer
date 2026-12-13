import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';
import { tvSpacing } from '@/theme/tvTheme';

type TvPlayerSidePanelProps = {
  children: ReactNode;
  /** What a screen reader says for the press that closes the panel, e.g. "Close description". */
  closeLabel: string;
  onClose: () => void;
};

/**
 * A panel beside the shrunk video, as in YouTube's TV app. Back or OK closes it, and it is the
 * only thing the focus can reach while it is open. It sits beside the video because nothing may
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
    <View style={styles.panel}>
      {/* Holds the focus, so the remote's up and down reach the panel's own handling. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        hasTVPreferredFocus
        onPress={onClose}
        style={styles.focusHolder}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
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
