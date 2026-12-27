import { recordMetadata } from '@/lib/record-metadata';

export const generateMetadata = recordMetadata('occasions');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
