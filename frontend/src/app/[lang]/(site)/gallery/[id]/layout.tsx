import { recordMetadata } from '@/lib/record-metadata';

export const generateMetadata = recordMetadata('gallery');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
