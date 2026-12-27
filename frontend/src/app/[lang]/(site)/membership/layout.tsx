import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('nav.membership');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
