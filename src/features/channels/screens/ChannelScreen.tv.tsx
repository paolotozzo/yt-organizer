import { useLocalSearchParams } from 'expo-router';

import { TvChannelView } from '@/features/channels/components/tv/TvChannelView';

/** A channel's own page on Google TV, opened over the sections: see TvChannelView. */
export function ChannelScreen() {
  const { channelId } = useLocalSearchParams<{ channelId: string }>();
  return <TvChannelView channelId={channelId} />;
}
