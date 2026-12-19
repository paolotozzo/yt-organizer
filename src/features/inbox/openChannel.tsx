import { router } from 'expo-router';
import { createContext, useContext } from 'react';

type OpenChannel = (channelId: string) => void;

/** Opens the channel's own screen. */
function openChannelScreen(channelId: string): void {
  router.push({ pathname: '/channels/[channelId]', params: { channelId } });
}

const OpenChannelContext = createContext<OpenChannel>(openChannelScreen);

/**
 * Lets a screen decide what opening a channel from its channel list does. The web app's desktop
 * Channels shows the channel beside the list (ChannelBrowserScreen.web.tsx); everywhere else a
 * channel opens on its own screen.
 */
export const OpenChannelProvider = OpenChannelContext.Provider;

export function useOpenChannel(): OpenChannel {
  return useContext(OpenChannelContext);
}

const OpenChannelIdContext = createContext<string | null>(null);

/**
 * The channel shown beside the channel list, which the list marks as open. Null wherever a
 * channel opens on its own screen.
 */
export const OpenChannelIdProvider = OpenChannelIdContext.Provider;

export function useOpenChannelId(): string | null {
  return useContext(OpenChannelIdContext);
}
