import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('nav.incubator');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
