import type { ComponentProps, ComponentRef, Ref } from 'react';
import { TVFocusGuideView, type View } from 'react-native';

/** A native view the remote's focus can be sent to. */
export type TvFocusableView = ComponentRef<typeof View> & { requestTVFocus?: () => void };

type TvFocusGuideProps = ComponentProps<typeof TVFocusGuideView> & {
  ref?: Ref<TvFocusableView>;
};

/**
 * React Native's TVFocusGuideView with its `ref` typed. The component passes the ref to its native
 * view, whose requestTVFocus sends the focus into the guide (to its destination or the child last
 * focused), but the generated TypeScript types leave the prop out.
 */
export function TvFocusGuide(props: TvFocusGuideProps) {
  return <TVFocusGuideView {...(props as ComponentProps<typeof TVFocusGuideView>)} />;
}
