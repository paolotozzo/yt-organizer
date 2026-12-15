import { useCallback, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import {
  useTVEventHandler,
  type LayoutChangeEvent,
  type ScrollView,
  type TVRemoteEvent,
} from 'react-native';

/** Each step scrolls by this share of the visible height, as YouTube's TV app does. */
const SCROLL_STEP_SHARE = 0.33;
/** While up or down is held, the text moves one step this often: about as long as a step takes. */
const HELD_STEP_INTERVAL_MILLISECONDS = 250;

type ScrollDirection = 1 | -1;
type ScrollPress = { direction: ScrollDirection; isHeld: boolean };

/**
 * Scrolls text that has nothing to focus in it with the remote: one step per press of up or down,
 * and step after step while the button is held.
 *
 * Give the ScrollView `scrollEnabled={false}`. Android's ScrollView otherwise scrolls on up and
 * down too, by its own step, and the two scrolls pull the text back and forth.
 */
export function useRemoteScrolling(
  scrollViewRef: RefObject<ComponentRef<typeof ScrollView> | null>,
) {
  /** Where the text is heading, so a press during a scroll adds a whole step to it. */
  const targetOffsetRef = useRef(0);
  const visibleHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollOneStep = useCallback(
    (direction: ScrollDirection) => {
      const maxOffset = Math.max(0, contentHeightRef.current - visibleHeightRef.current);
      const step = visibleHeightRef.current * SCROLL_STEP_SHARE;
      const nextOffset = clamp(targetOffsetRef.current + direction * step, 0, maxOffset);

      if (nextOffset !== targetOffsetRef.current) {
        targetOffsetRef.current = nextOffset;
        scrollViewRef.current?.scrollTo({ y: nextOffset, animated: true });
      }
    },
    [scrollViewRef],
  );

  const stopHeldScroll = useCallback(() => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const startHeldScroll = useCallback(
    (direction: ScrollDirection) => {
      stopHeldScroll();
      scrollOneStep(direction);
      holdTimerRef.current = setInterval(
        () => scrollOneStep(direction),
        HELD_STEP_INTERVAL_MILLISECONDS,
      );
    },
    [scrollOneStep, stopHeldScroll],
  );

  useEffect(() => stopHeldScroll, [stopHeldScroll]);

  // A short press is reported once, on release. A held button is reported as a long press when the
  // hold starts (key down) and again on release (key up).
  const handleRemoteEvent = useCallback(
    (event: TVRemoteEvent) => {
      const press = getScrollPress(event.eventType);
      const isKeyDown = Number(event.eventKeyAction) === 0;

      if (press === null) {
        return;
      }

      if (press.isHeld && isKeyDown) {
        startHeldScroll(press.direction);
      } else if (press.isHeld) {
        stopHeldScroll();
      } else if (!isKeyDown) {
        scrollOneStep(press.direction);
      }
    },
    [scrollOneStep, startHeldScroll, stopHeldScroll],
  );

  useTVEventHandler(handleRemoteEvent);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    visibleHeightRef.current = event.nativeEvent.layout.height;
  }, []);
  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeightRef.current = height;
  }, []);

  return { handleLayout, handleContentSizeChange };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getScrollPress(eventType: string): ScrollPress | null {
  switch (eventType) {
    case 'down':
      return { direction: 1, isHeld: false };
    case 'up':
      return { direction: -1, isHeld: false };
    case 'longDown':
      return { direction: 1, isHeld: true };
    case 'longUp':
      return { direction: -1, isHeld: true };
    default:
      return null;
  }
}
