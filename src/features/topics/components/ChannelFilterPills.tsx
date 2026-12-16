import { Avatar } from '@/components/Avatar';
import { FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { useTranslation } from 'react-i18next';

type ChannelFilterPillsProps = {
  channels: readonly SubscribedChannel[];
  /** The channel whose videos are shown, or null for all of them. */
  selectedChannelId: string | null;
  onSelect: (channelId: string | null) => void;
};

const PILL_AVATAR_SIZE = 26;

/** "All" followed by one pill per channel, with its avatar, to narrow a topic's feed. */
export function ChannelFilterPills({
  channels,
  selectedChannelId,
  onSelect,
}: ChannelFilterPillsProps) {
  const { t } = useTranslation();
  return (
    <FilterPillRow accessibilityLabel={t('navigation.channels')}>
      <FilterPill label={t('inbox.filterAll')} isSelected={selectedChannelId === null} onPress={() => onSelect(null)} />
      {channels.map((channel) => (
        <FilterPill
          key={channel.channelId}
          label={channel.title}
          leading={
            <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={PILL_AVATAR_SIZE} />
          }
          isSelected={selectedChannelId === channel.channelId}
          onPress={() => onSelect(channel.channelId)}
        />
      ))}
    </FilterPillRow>
  );
}
