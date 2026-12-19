import type { SubtitlesReport } from './videoSubtitles';

/**
 * The page the player screen's WebView loads: YouTube's official IFrame Player API, filling
 * the view, with a small bridge that reports playback to the app and takes commands back.
 * The player itself is never altered or covered, as YouTube's embedding terms require.
 */

/**
 * Messages the page sends to the app. Times are in seconds. Playback messages name their
 * video, since a report about the previous video can arrive after the next one was loaded.
 */
export type EmbedPageMessage =
  | { type: 'ready' }
  | {
      type: 'progress';
      videoId: string;
      positionSeconds: number;
      durationSeconds: number;
      /** False for the report sent when playback pauses or switches video. */
      isPlaying: boolean;
    }
  | { type: 'ended'; videoId: string }
  /** Sent on request and whenever playback starts, pauses or buffers; drives the TV controls. */
  | {
      type: 'status';
      videoId: string;
      positionSeconds: number;
      durationSeconds: number;
      isPlaying: boolean;
      playbackRate: number;
    }
  /** Sent on request and after each change of subtitles. */
  | ({ type: 'subtitles' } & SubtitlesReport)
  | { type: 'error'; errorCode: number };

/**
 * IFrame API errors meaning this video can't play outside YouTube: 101 and 150 when the
 * uploader disallows embedding, 153 when YouTube can't tell which app embeds it.
 */
const EMBED_REFUSED_ERROR_CODES: readonly number[] = [101, 150, 153];

export function isEmbedRefusedError(errorCode: number): boolean {
  return EMBED_REFUSED_ERROR_CODES.includes(errorCode);
}

/**
 * YouTube's privacy-enhanced embed host, which keeps no viewing history or tracking cookies.
 * The developer policies (III.E.4.j) require turning tracking off for Made for Kids videos.
 */
const PRIVACY_ENHANCED_PLAYER_HOST = 'https://www.youtube-nocookie.com';

/** How often the page reports the position while playing. */
const PROGRESS_REPORT_INTERVAL_MILLISECONDS = 5_000;

type EmbedPageOptions = {
  videoId: string;
  startSeconds: number;
  /** Where the page claims to be served from, which YouTube uses to identify the app. */
  origin: string;
  /** False hides YouTube's own controls, for the TV app, which has its own below the video. */
  showsYoutubeControls?: boolean;
  /** True embeds from the privacy-enhanced host, without tracking, as Made for Kids videos need. */
  isPrivacyEnhanced: boolean;
  /** True starts the video without sound, as browsers allow only muted videos to play unasked. */
  isMuted?: boolean;
};

export function buildEmbedPageHtml({
  videoId,
  startSeconds,
  origin,
  showsYoutubeControls = true,
  isPrivacyEnhanced,
  isMuted = false,
}: EmbedPageOptions): string {
  const playerOptions = {
    ...(isPrivacyEnhanced ? { host: PRIVACY_ENHANCED_PLAYER_HOST } : {}),
    videoId,
    playerVars: {
      autoplay: 1,
      playsinline: 1,
      controls: showsYoutubeControls ? 1 : 0,
      mute: isMuted ? 1 : 0,
      start: Math.floor(startSeconds),
      // Suggestions at the end come from the same channel only.
      rel: 0,
      origin,
    },
  };

  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #player { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
</style>
</head>
<body>
<div id="player"></div>
<script>
  var player = null;
  var progressTimer = null;
  // The player keeps reporting the subtitles a video started with, so later choices are kept here.
  var subtitleChoice = null;

  function send(message) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }

  function currentVideoId() {
    var videoData = player && player.getVideoData ? player.getVideoData() : null;
    return videoData && videoData.video_id ? videoData.video_id : null;
  }

  function reportProgress() {
    var videoId = currentVideoId();
    if (!videoId || !player.getDuration) {
      return;
    }
    send({
      type: 'progress',
      videoId: videoId,
      positionSeconds: player.getCurrentTime(),
      durationSeconds: player.getDuration(),
      isPlaying: player.getPlayerState() === YT.PlayerState.PLAYING,
    });
  }

  function reportStatus() {
    var videoId = currentVideoId();
    if (!videoId || !player.getDuration) {
      return;
    }
    send({
      type: 'status',
      videoId: videoId,
      positionSeconds: player.getCurrentTime(),
      durationSeconds: player.getDuration(),
      isPlaying: player.getPlayerState() === YT.PlayerState.PLAYING,
      playbackRate: player.getPlaybackRate ? player.getPlaybackRate() : 1,
    });
  }

  function toLanguage(track) {
    return { languageCode: track.languageCode, name: track.displayName || track.languageName };
  }

  // A translation is asked for as the original subtitles plus the language to turn them into.
  function toCaptionsTrack(choice) {
    if (!choice) {
      return {};
    }
    var track = { languageCode: choice.sourceLanguageCode };
    if (choice.isAutomatic) {
      track.kind = 'asr';
    }
    if (choice.languageCode !== choice.sourceLanguageCode) {
      track.translationLanguage = {
        languageCode: choice.languageCode,
        languageName: choice.name,
      };
    }
    return track;
  }

  function reportSubtitles() {
    var videoId = currentVideoId();
    if (!videoId || !player.getOption) {
      return;
    }
    var initialTrack = player.getOption('captions', 'track') || {};
    var initialLanguageCode = initialTrack.languageCode || null;
    var initialTranslation = initialTrack.translationLanguage
      ? toLanguage(initialTrack.translationLanguage)
      : null;
    var hasChoice = subtitleChoice !== null && subtitleChoice.videoId === videoId;
    send({
      type: 'subtitles',
      videoId: videoId,
      uploadedTracks: (player.getOption('captions', 'tracklist') || []).map(toLanguage),
      translationLanguages: (player.getOption('captions', 'translationLanguages') || []).map(toLanguage),
      initialLanguageCode: initialLanguageCode,
      initialTranslation: initialTranslation,
      activeLanguageCode: hasChoice
        ? subtitleChoice.languageCode
        : initialTranslation
          ? initialTranslation.languageCode
          : initialLanguageCode,
    });
  }

  function stopProgressReports() {
    if (progressTimer !== null) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
  }

  function handleStateChange(event) {
    reportStatus();

    if (event.data === YT.PlayerState.PLAYING) {
      stopProgressReports();
      progressTimer = setInterval(reportProgress, ${PROGRESS_REPORT_INTERVAL_MILLISECONDS});
      return;
    }

    stopProgressReports();

    if (event.data === YT.PlayerState.ENDED) {
      send({ type: 'ended', videoId: currentVideoId() });
    } else if (event.data === YT.PlayerState.PAUSED) {
      reportProgress();
    }
  }

  window.vidBentoPlayer = {
    pause: function () {
      if (player && player.pauseVideo) {
        player.pauseVideo();
      }
    },
    togglePlayback: function () {
      if (!player || !player.getPlayerState) {
        return;
      }
      if (player.getPlayerState() === YT.PlayerState.PLAYING) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    },
    seekBy: function (seconds) {
      if (player && player.getCurrentTime && player.seekTo) {
        player.seekTo(Math.max(0, player.getCurrentTime() + seconds), true);
      }
    },
    seekTo: function (seconds) {
      if (player && player.seekTo) {
        player.seekTo(seconds, true);
        player.playVideo();
      }
    },
    loadVideo: function (videoId, startSeconds) {
      if (player && player.loadVideoById) {
        reportProgress();
        player.loadVideoById({ videoId: videoId, startSeconds: startSeconds });
      }
    },
    setPlaybackRate: function (rate) {
      if (player && player.setPlaybackRate) {
        player.setPlaybackRate(rate);
        setTimeout(reportStatus, 200);
      }
    },
    // Takes a SubtitleChoice, or null to turn them off.
    setSubtitles: function (choice) {
      if (!player || !player.setOption) {
        return;
      }
      player.setOption('captions', 'track', toCaptionsTrack(choice));
      subtitleChoice = {
        videoId: currentVideoId(),
        languageCode: choice ? choice.languageCode : null,
      };
      reportSubtitles();
    },
    setMuted: function (isMuted) {
      if (player && player.mute && player.unMute) {
        if (isMuted) {
          player.mute();
        } else {
          player.unMute();
        }
      }
    },
    // Answers at once, for the web app, whose page shares the app's window and can be asked.
    getPlaybackPosition: function () {
      if (!player || !player.getCurrentTime || !player.getDuration) {
        return null;
      }
      return { positionSeconds: player.getCurrentTime(), durationSeconds: player.getDuration() };
    },
    reportSubtitles: reportSubtitles,
    reportProgress: reportProgress,
    reportStatus: reportStatus,
  };

  function onYouTubeIframeAPIReady() {
    var options = ${JSON.stringify(playerOptions)};
    options.events = {
      onReady: function () { send({ type: 'ready' }); },
      onStateChange: handleStateChange,
      onError: function (event) { send({ type: 'error', errorCode: Number(event.data) }); },
    };
    player = new YT.Player('player', options);
  }
</script>
<script src="https://www.youtube.com/iframe_api"></script>
</body>
</html>`;
}

/** Reads a message from the page, ignoring anything that doesn't look like one. */
export function parseEmbedPageMessage(data: string): EmbedPageMessage | null {
  try {
    const message: unknown = JSON.parse(data);

    if (typeof message !== 'object' || message === null || !('type' in message)) {
      return null;
    }

    return message as EmbedPageMessage;
  } catch {
    return null;
  }
}
