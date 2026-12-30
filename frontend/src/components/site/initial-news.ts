'use client';
import { createContext } from 'react';
import type { Card } from '@/components/site/cards';

export type NewsList = { data: Card[]; meta: { totalPages: number; total: number } };
/** The list the server already read for this address (`key` = the query it answers). */
export const InitialNews = createContext<{ key: string; data: NewsList } | null>(null);
