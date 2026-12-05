/**
 * One place to report unexpected errors, so a crash-reporting service can be plugged in
 * without touching the code that reports them. Until one is installed with `setErrorReporter`,
 * reports only go to the console (Logcat or the Xcode console in release builds).
 */

/** Short, non-personal facts about where an error happened, e.g. `{ area: 'youtubeApi' }`. */
export type ErrorContext = Readonly<Record<string, string | number | boolean>>;

export type ErrorReporter = {
  captureError: (error: unknown, context?: ErrorContext) => void;
};

const consoleErrorReporter: ErrorReporter = {
  captureError: (error, context) => console.error('Reported error', context ?? {}, error),
};

let activeErrorReporter: ErrorReporter = consoleErrorReporter;

/**
 * Installs the crash-reporting service. A service must be installed only in release builds,
 * so development errors never reach it.
 */
export function setErrorReporter(reporter: ErrorReporter): void {
  activeErrorReporter = reporter;
}

export function reportError(error: unknown, context?: ErrorContext): void {
  try {
    activeErrorReporter.captureError(error, context);
  } catch (reporterError) {
    // Reporting must never be the reason the app fails.
    console.warn('Could not report an error', reporterError);
  }
}

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

type ReactNativeErrorUtils = {
  getGlobalHandler: () => GlobalErrorHandler;
  setGlobalHandler: (handler: GlobalErrorHandler) => void;
};

let isReportingUncaughtErrors = false;

/**
 * Reports errors nothing caught (in event handlers, timers or effects outside a render), then
 * hands them to React Native's own handler, which still shows the red screen in development
 * and closes the app on fatal errors in release builds.
 */
export function reportUncaughtErrors(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ReactNativeErrorUtils }).ErrorUtils;

  if (!errorUtils || isReportingUncaughtErrors) {
    return;
  }

  isReportingUncaughtErrors = true;
  const defaultHandler = errorUtils.getGlobalHandler();

  errorUtils.setGlobalHandler((error, isFatal) => {
    reportError(error, { area: 'uncaught', isFatal: Boolean(isFatal) });
    defaultHandler(error, isFatal);
  });
}
