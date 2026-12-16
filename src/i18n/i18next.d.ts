import 'i18next';

import type { englishTranslation } from './resources';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof englishTranslation };
    returnNull: false;
  }
}
