import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, Text } from 'react-native';

import { TvListRow, TvRadioRow } from '@/components/tv/TvListRow';
import {
  formatPlaybackRate,
  getPlaybackRate,
  NORMAL_PLAYBACK_RATE,
  PLAYBACK_RATES,
} from '@/features/player/playbackRate';
import { useTvPlayerStatus, type TvPlayerStatusStore } from '@/features/player/tvPlayerStatusStore';
import { useSpokenLanguage } from '@/features/player/useSpokenLanguage';
import {
  getDeviceLanguageCode,
  listSubtitleChoices,
  needsSpokenLanguage,
  type SubtitleChoice,
  type SubtitlesReport,
} from '@/features/player/videoSubtitles';

import { TvPlayerSidePanel } from './TvPlayerSidePanel';
import { tvSidePanelStyles } from './tvSidePanelStyles';

type TvPlayerSettingsPanelProps = {
  videoId: string;
  statusStore: TvPlayerStatusStore;
  /** Null until the player has answered. */
  subtitles: SubtitlesReport | null;
  onPlaybackRateChange: (rate: number) => void;
  onSubtitlesChange: (choice: SubtitleChoice | null) => void;
  onClose: () => void;
};

type SettingsPage = 'menu' | 'subtitles' | 'speed';

/**
 * The player's settings beside the shrunk video, as a menu with a page for each setting; Back
 * returns from a page to the menu. The audio track and the quality are missing because the
 * embedded player gives apps no way to change them.
 */
export function TvPlayerSettingsPanel({
  videoId,
  statusStore,
  subtitles,
  onPlaybackRateChange,
  onSubtitlesChange,
  onClose,
}: TvPlayerSettingsPanelProps) {
  const [page, setPage] = useState<SettingsPage>('menu');
  const [lastPage, setLastPage] = useState<SettingsPage>('subtitles');
  const playbackRate = useTvPlayerStatus(statusStore, getPlaybackRate);
  const spokenLanguage = useSpokenLanguage(videoId, needsSpokenLanguage(subtitles));
  const isLoadingSubtitles = subtitles === null || spokenLanguage.isLookingUp;
  const spokenLanguageCode = subtitles?.initialLanguageCode ?? spokenLanguage.languageCode;
  const subtitleChoices = isLoadingSubtitles
    ? []
    : listSubtitleChoices(subtitles, spokenLanguageCode, getDeviceLanguageCode());
  const activeSubtitles = subtitleChoices.find(
    ({ languageCode }) => languageCode === subtitles?.activeLanguageCode,
  );

  const subtitlesNote = isLoadingSubtitles
    ? 'Loading subtitles…'
    : describeSubtitleLimits(subtitleChoices, spokenLanguageCode);

  function openPage(nextPage: SettingsPage) {
    setPage(nextPage);
    setLastPage(nextPage);
  }
  const returnToMenu = useCallback(() => setPage('menu'), []);

  if (page === 'speed') {
    return (
      <SettingsPanelPage key="speed" title="Playback speed" onClose={returnToMenu}>
        {PLAYBACK_RATES.map((rate) => (
          <TvRadioRow
            key={rate}
            label={describePlaybackRate(rate)}
            isChecked={rate === playbackRate}
            hasTVPreferredFocus={rate === playbackRate}
            onPress={() => onPlaybackRateChange(rate)}
          />
        ))}
      </SettingsPanelPage>
    );
  }

  if (page === 'subtitles') {
    return (
      <SettingsPanelPage key="subtitles" title="Subtitles" onClose={returnToMenu}>
        <TvRadioRow
          label="Off"
          isChecked={!activeSubtitles}
          hasTVPreferredFocus={!activeSubtitles}
          onPress={() => onSubtitlesChange(null)}
        />
        {subtitleChoices.map((choice) => (
          <TvRadioRow
            key={choice.languageCode}
            label={choice.name}
            detail={describeSubtitleOrigin(choice)}
            isChecked={choice === activeSubtitles}
            hasTVPreferredFocus={choice === activeSubtitles}
            onPress={() => onSubtitlesChange(choice)}
          />
        ))}
        {subtitlesNote ? <Text style={tvSidePanelStyles.note}>{subtitlesNote}</Text> : null}
      </SettingsPanelPage>
    );
  }

  return (
    <SettingsPanelPage key="menu" title="Settings" onClose={onClose}>
      <TvListRow
        label="Subtitles"
        iconName="closed-caption-outline"
        detail={activeSubtitles?.name ?? 'Off'}
        hasTVPreferredFocus={lastPage === 'subtitles'}
        onPress={() => openPage('subtitles')}
      />
      <TvListRow
        label="Speed"
        iconName="speedometer"
        detail={describePlaybackRate(playbackRate)}
        hasTVPreferredFocus={lastPage === 'speed'}
        onPress={() => openPage('speed')}
      />
    </SettingsPanelPage>
  );
}

type SettingsPanelPageProps = { title: string; children: ReactNode; onClose: () => void };

function SettingsPanelPage({ title, children, onClose }: SettingsPanelPageProps) {
  return (
    <TvPlayerSidePanel onClose={onClose}>
      <Text style={tvSidePanelStyles.title}>{title}</Text>
      <ScrollView
        style={tvSidePanelStyles.list}
        contentContainerStyle={tvSidePanelStyles.listContent}
      >
        {children}
      </ScrollView>
    </TvPlayerSidePanel>
  );
}

function describeSubtitleOrigin(choice: SubtitleChoice): string | undefined {
  if (choice.isAutomatic) {
    return 'Automatic';
  }

  return choice.languageCode === choice.sourceLanguageCode ? undefined : 'Translated';
}

function describeSubtitleLimits(
  choices: readonly SubtitleChoice[],
  spokenLanguageCode: string | null,
): string | null {
  if (choices.length === 0) {
    return 'This video has no subtitles.';
  }

  const areAutomatic = choices.some(({ isAutomatic }) => isAutomatic);
  return areAutomatic && spokenLanguageCode === null
    ? 'YouTube doesn’t say which language this video is in. Subtitles only appear if you choose that one.'
    : null;
}

function describePlaybackRate(rate: number): string {
  return rate === NORMAL_PLAYBACK_RATE ? 'Normal' : formatPlaybackRate(rate);
}
