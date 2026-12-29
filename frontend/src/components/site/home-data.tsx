'use client';
import { useMemo } from 'react';
import { HomeSeed } from './home-sections';

/** Hands the server-read data of the lower home sections to them. */
export function HomeData({ children, agenda, women, gallery }: { children: React.ReactNode; agenda?: any; women?: any; gallery?: any }) {
  const value = useMemo(() => ({ agenda, women, gallery }), [agenda, women, gallery]);
  return <HomeSeed.Provider value={value}>{children}</HomeSeed.Provider>;
}
