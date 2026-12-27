import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('sec.gallery');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
