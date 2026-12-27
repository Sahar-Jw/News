import { recordMetadata } from '@/lib/record-metadata';

export const generateMetadata = recordMetadata('training/courses');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
