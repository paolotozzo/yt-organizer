import packages from './openSourcePackages.json';

export type OpenSourcePackage = {
  name: string;
  version: string;
  /** An SPDX expression such as "MIT" or "(MIT OR Apache-2.0)". */
  license: string;
  /** The project's page, usually its source repository, when the package names one. */
  url: string | null;
};

/**
 * The open-source packages the app is built from, sorted by name. Generated from
 * package-lock.json by `npm run licenses:generate`; regenerate after changing dependencies.
 */
export const OPEN_SOURCE_PACKAGES: readonly OpenSourcePackage[] = packages;
