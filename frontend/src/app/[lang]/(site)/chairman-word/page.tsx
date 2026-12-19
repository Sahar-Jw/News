'use client';
import { WordView } from '@/components/site/word-view';
import { useSite } from '@/components/site/site-context';

/**
 * The chairman's word: the page behind the home card. It shows only the word written in Settings -> Home page -> Chairman's word
 * (Arabic text on the Arabic site, English text on the English site), not a list of news. It works even while the card is hidden.
 */
export default function ChairmanWordPage() {
  const { loc } = useSite();
  const data = { image: '', title: loc('chairman', 'title'), description: '', word: loc('chairman', 'word') };
  return <WordView data={data} />;
}
