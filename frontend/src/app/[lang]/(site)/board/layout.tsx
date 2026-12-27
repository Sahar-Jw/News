import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('board.title');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
