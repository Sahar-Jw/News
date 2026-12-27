import { sectionMetadata } from '@/lib/section-metadata';

export const generateMetadata = sectionMetadata('contact.title');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
