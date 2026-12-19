import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Dropdown, type DropdownOption } from '@/components/Dropdown';
import { FilterPill } from '@/components/FilterPill';
import { FilterPillRow } from '@/components/FilterPillRow';
import { useDesktopLayout } from '@/features/layout/desktopLayout';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { useTranslation } from 'react-i18next';

type ChannelFilterPillsProps = {
  channels: readonly SubscribedChannel[];
  /** The channel whose videos are shown, or null for all of them. */
  selectedChannelId: string | null;
  onSelect: (channelId: string | null) => void;
};

const PILL_AVATAR_SIZE = 26;
const MENU_AVATAR_SIZE = 22;
/** The dropdown's value for every channel; a channel id is never empty. */
const ALL_CHANNELS_KEY = '';

/**
 * "All" followed by one pill per channel, with its avatar, to narrow a topic's feed. The web
 * app's desktop layout shows the same choices as a dropdown with a search field.
 */
export function ChannelFilterPills(props: ChannelFilterPillsProps) {
  const { isDesktop } = useDesktopLayout();
  return isDesktop ? <ChannelFilterDropdown {...props} /> : <ChannelFilterPillRow {...props} />;
}

function ChannelFilterDropdown({ channels, selectedChannelId, onSelect }: ChannelFilterPillsProps) {
  const { t } = useTranslation();
  const options = useMemo<DropdownOption<string>[]>(
    () => [
      { value: ALL_CHANNELS_KEY, label: t('inbox.allChannels'), iconName: 'account-box-multiple-outline' },
      ...channels.map((channel) => ({
        value: channel.channelId,
        label: channel.title,
        leading: (
          <Avatar imageUrl={channel.thumbnailUrl} name={channel.title} size={MENU_AVATAR_SIZE} />
        ),
      })),
    ],
    [channels, t],
  );

  return (
    <Dropdown
      options={options}
      selectedValue={selectedChannelId ?? ALL_CHANNELS_KEY}
      onSelect={(channelId) => onSelect(channelId === ALL_CHANNELS_KEY ? null : channelId)}
      accessibilityLabel={t('navigation.channels')}
      // A handful of channels needs no search.
      searchPlaceholder={channels.length > 8 ? t('inbox.searchChannels') : undefined}
      style={styles.dropdown}
    />
  );
}

function ChannelFilterPillRow({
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

const styles = StyleSheet.create({
  dropdown: {
    width: 280,
  },
});
