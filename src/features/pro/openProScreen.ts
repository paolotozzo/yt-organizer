import { router } from 'expo-router';

/** Opens the Pro screen, which explains Pro and, on the web, sells it. */
export function openProScreen(): void {
  router.push('/pro');
}
