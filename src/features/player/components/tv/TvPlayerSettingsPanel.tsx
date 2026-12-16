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
import { i18n } from '@/i18n/i18n';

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
    ? i18n.t('player.subtitles.loading')
    : describeSubtitleLimits(subtitleChoices, spokenLanguageCode);

  function openPage(nextPage: SettingsPage) {
    setPage(nextPage);
    setLastPage(nextPage);
  }
  const returnToMenu = useCallback(() => setPage('menu'), []);

  if (page === 'speed') {
    return (
      <SettingsPanelPage key="speed" title={i18n.t('player.speed.title')} onClose={returnToMenu}>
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
      <SettingsPanelPage key="subtitles" title={i18n.t('player.subtitles.title')} onClose={returnToMenu}>
        <TvRadioRow
          label={i18n.t('player.subtitles.off')}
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
    <SettingsPanelPage key="menu" title={i18n.t('player.settings')} onClose={onClose}>
      <TvListRow
        label={i18n.t('player.subtitles.title')}
        iconName="closed-caption-outline"
        detail={activeSubtitles?.name ?? i18n.t('player.subtitles.off')}
        hasTVPreferredFocus={lastPage === 'subtitles'}
        onPress={() => openPage('subtitles')}
      />
      <TvListRow
        label={i18n.t('player.speed.menuLabel')}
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
    return i18n.t('player.subtitles.automatic');
  }

  return choice.languageCode === choice.sourceLanguageCode
    ? undefined
    : i18n.t('player.subtitles.translated');
}

function describeSubtitleLimits(
  choices: readonly SubtitleChoice[],
  spokenLanguageCode: string | null,
): string | null {
  if (choices.length === 0) {
    return i18n.t('player.subtitles.none');
  }

  const areAutomatic = choices.some(({ isAutomatic }) => isAutomatic);
  return areAutomatic && spokenLanguageCode === null
    ? i18n.t('player.subtitles.unknownLanguage')
    : null;
}

function describePlaybackRate(rate: number): string {
  return rate === NORMAL_PLAYBACK_RATE ? i18n.t('player.speed.normal') : formatPlaybackRate(rate);
}
