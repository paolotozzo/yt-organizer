import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/features/auth/AuthProvider';

const AVATAR_SIZE = 36;

/** The account avatar, which opens Settings: the account's actions all live there. */
export function AccountMenuButton() {
  const { t } = useTranslation();
  const { session } = useAuth();

  if (!session) {
    return null;
  }

  const { user } = session;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.account.label', { email: user.email })}
      accessibilityHint={t('home.account.opensSettings')}
      onPress={() => router.push('/settings')}
      hitSlop={8}
    >
      <Avatar imageUrl={user.photoUrl} name={user.displayName} size={AVATAR_SIZE} />
    </Pressable>
  );
}
