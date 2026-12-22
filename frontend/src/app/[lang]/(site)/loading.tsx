import { Center, Spinner } from '@/components/ui/ui';

/**
 * Shown inside the page area the moment a link is pressed, while the next page is prepared: the header, menu and footer stay where they are,
 * so a click reacts immediately instead of the old page freezing. (Not a full-screen loader.)
 */
export default function Loading() {
  return <Center><Spinner /></Center>;
}
