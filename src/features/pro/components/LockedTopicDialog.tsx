import { createContext, useCallback, useContext, useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { colors } from '@/theme/colors';

import { openProScreen } from '../openProScreen';
import { useProAccess } from '../ProAccessProvider';

type ExplainLockedTopic = (topicName: string) => void;

const LockedTopicDialogContext = createContext<ExplainLockedTopic | null>(null);

/** Opens the dialog that says why a topic can't be opened on Free, and leads to Pro. */
export function useExplainLockedTopic(): ExplainLockedTopic {
  const explainLockedTopic = useContext(LockedTopicDialogContext);

  if (!explainLockedTopic) {
    throw new Error('useExplainLockedTopic must be used inside LockedTopicDialogProvider');
  }

  return explainLockedTopic;
}

/** Holds the one dialog about locked topics, which any topic menu can open. */
export function LockedTopicDialogProvider({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const { config } = useProAccess();
  const [topicName, setTopicName] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  // The name stays while the dialog closes, so its title doesn't change during the animation.
  const explainLockedTopic = useCallback((lockedTopicName: string) => {
    setTopicName(lockedTopicName);
    setIsVisible(true);
  }, []);

  function close() {
    setIsVisible(false);
  }

  function openPro() {
    close();
    openProScreen();
  }

  return (
    <LockedTopicDialogContext.Provider value={explainLockedTopic}>
      {children}
      <BottomSheet
        isVisible={isVisible}
        title={t('pro.lockedTopic.title', { topic: topicName })}
        onClose={close}
      >
        <Text style={styles.message}>
          {t('pro.lockedTopic.message', { count: config.freeTopicLimit })}
        </Text>
        <PrimaryButton label={t('pro.seePro')} onPress={openPro} />
      </BottomSheet>
    </LockedTopicDialogContext.Provider>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
});
