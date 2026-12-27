import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('doc.title');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
