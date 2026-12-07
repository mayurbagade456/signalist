'use client';

import { useCallback } from 'react';
import { createLocalStore } from '@/lib/local-store';
import type { PriceAlert } from '@/lib/alerts';

const EMPTY: PriceAlert[] = [];
const store = createLocalStore<PriceAlert[]>('signalist.alerts', EMPTY);

export const readAlerts = store.read;
export const writeAlerts = store.write;

export function useAlerts() {
    const alerts = store.useStore();

    const add = useCallback((alert: Omit<PriceAlert, 'id' | 'createdAt'>) => {
        const created: PriceAlert = { ...alert, id: crypto.randomUUID(), createdAt: Date.now() };
        store.write([created, ...store.read()]);
        return created;
    }, []);

    const remove = useCallback((id: string) => {
        store.write(store.read().filter((a) => a.id !== id));
    }, []);

    const clearTriggered = useCallback(() => {
        store.write(store.read().filter((a) => a.triggeredAt === undefined));
    }, []);

    return { alerts, add, remove, clearTriggered };
}
