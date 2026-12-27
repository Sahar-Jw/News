import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('site.faq');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
