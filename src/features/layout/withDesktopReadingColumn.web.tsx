import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { useDesktopLayout } from './desktopLayout';
import { DESKTOP_READING_WIDTH } from './desktopLayoutSizes';

/**
 * A screen made of rows and cards rather than a video grid (Home, Topics, Your list,
 * Settings), centered at a readable width in the desktop layout instead of stretched across a
 * wide window. In a phone's browser it is drawn as on the phone.
 */
export function withDesktopReadingColumn<Props extends object>(
  Screen: ComponentType<Props>,
): ComponentType<Props> {
  function ScreenInReadingColumn(props: Props) {
    const { isDesktop } = useDesktopLayout();

    if (!isDesktop) {
      return <Screen {...props} />;
    }

    return (
      <View style={styles.backdrop}>
        <View style={styles.column}>
          <Screen {...props} />
        </View>
      </View>
    );
  }

  ScreenInReadingColumn.displayName = `withDesktopReadingColumn(${Screen.displayName ?? Screen.name})`;
  return ScreenInReadingColumn;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.background,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: DESKTOP_READING_WIDTH,
    alignSelf: 'center',
  },
});
