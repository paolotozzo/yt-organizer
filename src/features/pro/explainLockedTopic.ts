import { router } from 'expo-router';

import { showAlert } from '@/components/appAlert';
import { i18n } from '@/i18n/i18n';

import { openProScreen } from './openProScreen';

/** Says why a topic can't be opened on Free, with the ways to get it back. */
export function explainLockedTopic(topicName: string): void {
  showAlert(
    i18n.t('pro.lockedTopic.title', { topic: topicName }),
    i18n.t('pro.lockedTopic.message'),
    [
      { text: i18n.t('common.cancel'), style: 'cancel' },
      // The Topics page has the button to choose them, and says when they can change again.
      { text: i18n.t('pro.lockedTopics.change'), onPress: () => router.navigate('/topics') },
      { text: i18n.t('pro.seePro'), onPress: openProScreen },
    ],
  );
}
