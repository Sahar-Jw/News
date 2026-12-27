import { recordMetadata } from '@/lib/record-metadata';

export const generateMetadata = recordMetadata('documents');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
