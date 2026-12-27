import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('nav.committees');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
