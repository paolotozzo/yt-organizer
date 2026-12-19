import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import type { IconName } from '@/components/IconButton';
import { colors, spacing } from '@/theme/colors';
import { isHovered } from '@/utils/pressableState';

export type DropdownOption<Value extends string | number> = {
  value: Value;
  label: string;
  /** A quiet second line, e.g. what a sort order does. */
  description?: string;
  /** Quiet text at the end of the row, e.g. how many channels a topic has. */
  detail?: string;
  iconName?: IconName;
  /** Drawn before the label instead of an icon, e.g. a channel avatar. */
  leading?: ReactNode;
  /** Greyed out but still clickable, e.g. a locked topic that says why when clicked. */
  isDimmed?: boolean;
};

type DropdownProps<Value extends string | number> = {
  options: readonly DropdownOption<Value>[];
  selectedValue: Value;
  onSelect: (value: Value) => void;
  /** What is being chosen, read out by screen readers, e.g. "Topic". */
  accessibilityLabel: string;
  /** Quiet words before the chosen option in the button, e.g. "Sorted by". */
  caption?: string;
  /** An icon at the start of the button. */
  iconName?: IconName;
  /** "compact" is a lower button for toolbars. */
  size?: 'regular' | 'compact';
  /** Adds a field at the top of the menu that narrows a long list as you type. */
  searchPlaceholder?: string;
  /** The menu is at least as wide as the button; this makes it wider, e.g. for descriptions. */
  menuMinWidth?: number;
  /** Shown in the button after the chosen option, e.g. a spinner while the choice loads. */
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

type Anchor = { x: number; y: number; width: number; height: number };

const MENU_GAP = 6;
const WINDOW_MARGIN = 12;
const MENU_MAX_HEIGHT = 420;
/** Below this much room under the button, the menu opens above it when there is more there. */
const MENU_COMFORTABLE_HEIGHT = 240;

/**
 * A button showing the chosen option that opens a menu of all of them right under it, for the
 * web app's desktop layout, where a row of pills that scrolls sideways is awkward with a mouse.
 * Escape or a click outside closes the menu; the arrow keys move through it.
 */
export function Dropdown<Value extends string | number>({
  options,
  selectedValue,
  onSelect,
  accessibilityLabel,
  caption,
  iconName,
  size = 'regular',
  searchPlaceholder,
  menuMinWidth = 0,
  trailing,
  style,
}: DropdownProps<Value>) {
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const selectedOption = options.find((option) => option.value === selectedValue);

  function open() {
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
    });
  }

  function close() {
    setAnchor(null);
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${selectedOption?.label ?? ''}`}
        accessibilityState={{ expanded: anchor !== null }}
        onPress={open}
        style={(state) => [
          styles.trigger,
          size === 'compact' && styles.compactTrigger,
          isHovered(state) && styles.hoveredTrigger,
          anchor !== null && styles.openTrigger,
          style,
        ]}
      >
        {selectedOption?.leading}
        {iconName && !selectedOption?.leading ? (
          <MaterialCommunityIcons name={iconName} size={18} color={colors.textSecondary} />
        ) : null}
        <Text style={[styles.triggerLabel, size === 'compact' && styles.compactLabel]} numberOfLines={1}>
          {caption ? <Text style={styles.triggerCaption}>{caption} </Text> : null}
          {selectedOption?.label}
        </Text>
        {trailing}
        <MaterialCommunityIcons name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>

      {anchor ? (
        <DropdownMenu
          anchor={anchor}
          options={options}
          selectedValue={selectedValue}
          accessibilityLabel={accessibilityLabel}
          searchPlaceholder={searchPlaceholder}
          minWidth={menuMinWidth}
          onSelect={(value) => {
            close();
            onSelect(value);
          }}
          onClose={close}
        />
      ) : null}
    </>
  );
}

type DropdownMenuProps<Value extends string | number> = {
  anchor: Anchor;
  options: readonly DropdownOption<Value>[];
  selectedValue: Value;
  accessibilityLabel: string;
  searchPlaceholder?: string;
  minWidth: number;
  onSelect: (value: Value) => void;
  onClose: () => void;
};

function DropdownMenu<Value extends string | number>({
  anchor,
  options,
  selectedValue,
  accessibilityLabel,
  searchPlaceholder,
  minWidth,
  onSelect,
  onClose,
}: DropdownMenuProps<Value>) {
  const window = useWindowDimensions();
  const [searchQuery, setSearchQuery] = useState('');
  const selectedOptionRef = useRef<ComponentRef<typeof View>>(null);
  const visibleOptions = useMemo(() => {
    const words = searchQuery.trim().toLocaleLowerCase();
    return words.length === 0
      ? options
      : options.filter((option) => option.label.toLocaleLowerCase().includes(words));
  }, [options, searchQuery]);

  // The keyboard starts from the chosen option, which also scrolls it into view. A menu with
  // a search field starts there instead (autoFocus).
  useEffect(() => {
    if (!searchPlaceholder) {
      selectedOptionRef.current?.focus();
    }
  }, [searchPlaceholder]);

  const roomBelow = window.height - (anchor.y + anchor.height) - MENU_GAP - WINDOW_MARGIN;
  const roomAbove = anchor.y - MENU_GAP - WINDOW_MARGIN;
  const opensAbove = roomBelow < MENU_COMFORTABLE_HEIGHT && roomAbove > roomBelow;
  const width = Math.max(anchor.width, minWidth);
  // A menu wider than its button stays inside the window: it lines up with the button's right
  // edge when it would run past the window's.
  const wouldOverflowRight = anchor.x + width > window.width - WINDOW_MARGIN;
  const menuPosition: ViewStyle = {
    minWidth: width,
    maxWidth: window.width - 2 * WINDOW_MARGIN,
    maxHeight: Math.min(MENU_MAX_HEIGHT, opensAbove ? roomAbove : roomBelow),
    ...(opensAbove
      ? { bottom: window.height - anchor.y + MENU_GAP }
      : { top: anchor.y + anchor.height + MENU_GAP }),
    ...(wouldOverflowRight
      ? { right: Math.max(WINDOW_MARGIN, window.width - (anchor.x + anchor.width)) }
      : { left: anchor.x }),
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} focusable={false} onPress={onClose} />
      <View
        style={[styles.menu, menuPosition]}
        role="radiogroup"
        aria-label={accessibilityLabel}
        {...moveFocusWithArrowKeys}
      >
        {searchPlaceholder ? (
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={18} color={colors.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={searchPlaceholder}
              placeholderTextColor={colors.textSecondary}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={colors.accent}
              style={styles.searchInput}
              accessibilityLabel={searchPlaceholder}
            />
          </View>
        ) : null}
        <ScrollView contentContainerStyle={styles.options} keyboardShouldPersistTaps="handled">
          {visibleOptions.map((option) => {
            const isSelected = option.value === selectedValue;

            return (
              <Pressable
                key={option.value}
                ref={isSelected ? selectedOptionRef : undefined}
                role="radio"
                aria-checked={isSelected}
                accessibilityLabel={option.label}
                onPress={() => onSelect(option.value)}
                style={(state) => [
                  styles.option,
                  (isHovered(state) || state.pressed) && styles.hoveredOption,
                  option.isDimmed && styles.dimmedOption,
                ]}
              >
                {option.leading}
                {option.iconName && !option.leading ? (
                  <MaterialCommunityIcons
                    name={option.iconName}
                    size={18}
                    color={colors.textSecondary}
                  />
                ) : null}
                <View style={styles.optionTexts}>
                  <Text
                    style={[styles.optionLabel, isSelected && styles.selectedOptionLabel]}
                    numberOfLines={1}
                  >
                    {option.label}
                  </Text>
                  {option.description ? (
                    <Text style={styles.optionDescription} numberOfLines={2}>
                      {option.description}
                    </Text>
                  ) : null}
                </View>
                {option.detail ? <Text style={styles.optionDetail}>{option.detail}</Text> : null}
                <MaterialCommunityIcons
                  name="check"
                  size={18}
                  color={isSelected ? colors.accent : 'transparent'}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

type MenuKeyEvent = {
  key: string;
  currentTarget: unknown;
  preventDefault: () => void;
};

/**
 * Up and Down move through the options, Home and End jump to the first and last. Only the web
 * has these keys; the handler reads the page's own elements, which is all a menu is there.
 */
function moveFocus(event: MenuKeyEvent) {
  const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
  const isJump = event.key === 'Home' || event.key === 'End';

  if (!(event.key in steps) && !isJump) {
    return;
  }

  const menu = event.currentTarget as HTMLElement;
  const optionElements = [...menu.querySelectorAll<HTMLElement>('[role="radio"]')];
  const focusedIndex = optionElements.indexOf(document.activeElement as HTMLElement);
  const nextIndex = isJump
    ? event.key === 'Home'
      ? 0
      : optionElements.length - 1
    : Math.min(optionElements.length - 1, Math.max(0, focusedIndex + steps[event.key]));

  event.preventDefault();
  optionElements[nextIndex]?.focus();
}

/** React Native's own key events have no `key`; the web's, which these are, do. */
const moveFocusWithArrowKeys = {
  onKeyDown: moveFocus as unknown as ViewProps['onKeyDown'],
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    height: 40,
    paddingLeft: 12,
    paddingRight: spacing.small,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  compactTrigger: {
    height: 32,
    paddingLeft: 10,
    paddingRight: 6,
    borderRadius: 8,
    gap: 6,
  },
  hoveredTrigger: {
    borderColor: colors.controlBorderHovered,
    backgroundColor: colors.surfaceHovered,
  },
  openTrigger: {
    borderColor: colors.accent,
  },
  triggerLabel: {
    flexGrow: 1,
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  compactLabel: {
    fontSize: 13,
  },
  triggerCaption: {
    color: colors.textSecondary,
    fontWeight: '400',
  },
  menu: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surfaceRaised,
    boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  searchInput: {
    flex: 1,
    height: 40,
    color: colors.textPrimary,
    fontSize: 14,
  },
  options: {
    padding: 6,
    gap: 2,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 36,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: spacing.small,
    borderRadius: 8,
  },
  hoveredOption: {
    backgroundColor: colors.surfaceBorder,
  },
  dimmedOption: {
    opacity: 0.5,
  },
  optionTexts: {
    flex: 1,
    gap: 1,
  },
  optionLabel: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  selectedOptionLabel: {
    fontWeight: '700',
  },
  optionDescription: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  optionDetail: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
