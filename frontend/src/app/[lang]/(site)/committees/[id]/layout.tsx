import { recordMetadata } from '@/lib/record-metadata';

export const generateMetadata = recordMetadata('committees');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
