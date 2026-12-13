/**
 * The subtitles a video can show, from what YouTube's player page reports. Uploaded subtitles are
 * listed one by one, with the translation of them YouTube may be showing. Automatic ones aren't
 * listed: they exist in the language spoken in the video and the player can translate them into
 * any other, so the app offers a few languages.
 */

/** A language as the player names it, in the language of the device. */
export type SubtitleLanguage = { languageCode: string; name: string };

/** What the player page knows about the subtitles of the video it plays. */
export type SubtitlesReport = {
  videoId: string;
  /** The subtitles uploaded with the video; empty when it has only automatic ones, or none. */
  uploadedTracks: readonly SubtitleLanguage[];
  /** The languages subtitles can be translated into; empty for a video without any. */
  translationLanguages: readonly SubtitleLanguage[];
  /**
   * The language of the subtitles the player started the video with, before any translation;
   * null when it started without subtitles.
   */
  initialLanguageCode: string | null;
  /**
   * What those subtitles were translated into, if anything: YouTube carries a translation over
   * from one video to the next.
   */
  initialTranslation: SubtitleLanguage | null;
  /** The language showing now; null while subtitles are off. */
  activeLanguageCode: string | null;
};

export type SubtitleChoice = SubtitleLanguage & {
  /** The language of the subtitles it is made from; another one when it is a translation. */
  sourceLanguageCode: string;
  isAutomatic: boolean;
};

/** Offered for automatic subtitles besides the spoken language and the device's own. */
const COMMON_LANGUAGE_CODES: readonly string[] = ['en', 'es', 'it', 'fr', 'de', 'pt'];

/**
 * `spokenLanguageCode` is null when YouTube doesn't say it. Nothing can be translated then, so
 * each language is offered as if it were the spoken one, and only the right one shows subtitles.
 */
export function listSubtitleChoices(
  report: SubtitlesReport,
  spokenLanguageCode: string | null,
  deviceLanguageCode: string,
): SubtitleChoice[] {
  return report.uploadedTracks.length > 0
    ? listUploadedChoices(report)
    : listAutomaticChoices(report, spokenLanguageCode, deviceLanguageCode);
}

function listUploadedChoices({
  uploadedTracks,
  initialLanguageCode,
  initialTranslation,
}: SubtitlesReport): SubtitleChoice[] {
  const choices = uploadedTracks.map((track) => ({
    ...track,
    sourceLanguageCode: track.languageCode,
    isAutomatic: false,
  }));
  const isTranslationListed = uploadedTracks.some(
    ({ languageCode }) => languageCode === initialTranslation?.languageCode,
  );

  if (initialTranslation === null || initialLanguageCode === null || isTranslationListed) {
    return choices;
  }

  return [
    { ...initialTranslation, sourceLanguageCode: initialLanguageCode, isAutomatic: false },
    ...choices,
  ];
}

function listAutomaticChoices(
  { translationLanguages }: SubtitlesReport,
  spokenLanguageCode: string | null,
  deviceLanguageCode: string,
): SubtitleChoice[] {
  const findLanguage = (code: string) =>
    translationLanguages.find(({ languageCode }) => languageCode === code);

  if (spokenLanguageCode !== null && !findLanguage(spokenLanguageCode)) {
    return [];
  }

  const offeredCodes = new Set([
    ...(spokenLanguageCode ? [spokenLanguageCode] : []),
    deviceLanguageCode,
    ...COMMON_LANGUAGE_CODES,
  ]);

  return [...offeredCodes].flatMap((code) => {
    const language = findLanguage(code);
    return language
      ? [{ ...language, sourceLanguageCode: spokenLanguageCode ?? code, isAutomatic: true }]
      : [];
  });
}

/**
 * Whether the player can't tell which language automatic subtitles are in: it only says so for a
 * video that started with them on.
 */
export function needsSpokenLanguage(report: SubtitlesReport | null): boolean {
  return (
    report !== null &&
    report.uploadedTracks.length === 0 &&
    report.translationLanguages.length > 0 &&
    report.initialLanguageCode === null
  );
}

/** A language code without its region, e.g. "it" for "it-IT". */
export function withoutRegion(languageCode: string): string {
  return languageCode.split('-')[0];
}

export function getDeviceLanguageCode(): string {
  return withoutRegion(Intl.DateTimeFormat().resolvedOptions().locale);
}
