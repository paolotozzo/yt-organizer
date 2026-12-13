import { describe, expect, it } from '@jest/globals';

import { listSubtitleChoices, needsSpokenLanguage, type SubtitlesReport } from './videoSubtitles';

const ENGLISH = { languageCode: 'en', name: 'English' };
const ITALIAN = { languageCode: 'it', name: 'Italian' };
const JAPANESE = { languageCode: 'ja', name: 'Japanese' };

function buildReport(changes: Partial<SubtitlesReport>): SubtitlesReport {
  return {
    videoId: 'video',
    uploadedTracks: [],
    translationLanguages: [ENGLISH, ITALIAN, JAPANESE],
    initialLanguageCode: null,
    initialTranslation: null,
    activeLanguageCode: null,
    ...changes,
  };
}

describe('listSubtitleChoices', () => {
  it('offers exactly the uploaded subtitles when there are any', () => {
    const choices = listSubtitleChoices(buildReport({ uploadedTracks: [JAPANESE] }), 'en', 'it');

    expect(choices).toEqual([{ ...JAPANESE, sourceLanguageCode: 'ja', isAutomatic: false }]);
  });

  it('adds the translation YouTube shows of an uploaded one, unless that is uploaded too', () => {
    const report = buildReport({
      uploadedTracks: [JAPANESE],
      initialLanguageCode: 'ja',
      initialTranslation: ITALIAN,
    });

    expect(listSubtitleChoices(report, null, 'it')).toEqual([
      { ...ITALIAN, sourceLanguageCode: 'ja', isAutomatic: false },
      { ...JAPANESE, sourceLanguageCode: 'ja', isAutomatic: false },
    ]);
    expect(
      listSubtitleChoices({ ...report, uploadedTracks: [JAPANESE, ITALIAN] }, null, 'it'),
    ).toHaveLength(2);
  });

  it('offers automatic ones in the spoken language first, then the device’s, each once', () => {
    const choices = listSubtitleChoices(buildReport({}), 'ja', 'it');

    expect(choices.map(({ languageCode }) => languageCode)).toEqual(['ja', 'it', 'en']);
    expect(choices.every(({ sourceLanguageCode }) => sourceLanguageCode === 'ja')).toBe(true);
  });

  it('offers each language untranslated when the spoken one is unknown', () => {
    expect(listSubtitleChoices(buildReport({}), null, 'it')).toEqual([
      { ...ITALIAN, sourceLanguageCode: 'it', isAutomatic: true },
      { ...ENGLISH, sourceLanguageCode: 'en', isAutomatic: true },
    ]);
  });

  it('offers nothing for a video without speech', () => {
    // YouTube's language code for no speech.
    expect(listSubtitleChoices(buildReport({}), 'zxx', 'it')).toEqual([]);
  });

  it('offers nothing for a video without subtitles', () => {
    expect(listSubtitleChoices(buildReport({ translationLanguages: [] }), 'en', 'it')).toEqual([]);
  });
});

describe('needsSpokenLanguage', () => {
  it('only asks when automatic subtitles exist and the player did not name their language', () => {
    expect(needsSpokenLanguage(buildReport({}))).toBe(true);
    expect(needsSpokenLanguage(buildReport({ initialLanguageCode: 'en' }))).toBe(false);
    expect(needsSpokenLanguage(buildReport({ uploadedTracks: [ENGLISH] }))).toBe(false);
    expect(needsSpokenLanguage(buildReport({ translationLanguages: [] }))).toBe(false);
    expect(needsSpokenLanguage(null)).toBe(false);
  });
});
