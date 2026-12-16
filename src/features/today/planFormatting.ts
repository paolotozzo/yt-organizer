import { i18n } from '@/i18n/i18n';

/** ["Tech"] -> "Tech", ["Tech", "Health", "News"] -> "Tech, Health and News". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }

  return i18n.t('common.listAnd', {
    items: names.slice(0, -1).join(', '),
    last: names[names.length - 1],
  });
}
