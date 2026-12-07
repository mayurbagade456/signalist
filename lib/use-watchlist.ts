'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type WatchlistItem = { symbol: string; company: string; addedAt: number };

const STORAGE_KEY = 'signalist.watchlist';
const EMPTY: WatchlistItem[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedItems: WatchlistItem[] = EMPTY;

function read(): WatchlistItem[] {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    // useSyncExternalStore needs a referentially stable snapshot between changes
    if (raw === cachedRaw) return cachedItems;

    cachedRaw = raw;
    try {
        const parsed = raw ? JSON.parse(raw) : [];
        cachedItems = Array.isArray(parsed) ? parsed : EMPTY;
    } catch {
        cachedItems = EMPTY;
    }
    return cachedItems;
}

function write(items: WatchlistItem[]) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

export function useWatchlist() {
    const items = useSyncExternalStore(subscribe, read, () => EMPTY);

    const has = useCallback((symbol: string) => items.some((i) => i.symbol === symbol.toUpperCase()), [items]);

    const add = useCallback((symbol: string, company: string) => {
        const upper = symbol.toUpperCase();
        const current = read();
        if (current.some((i) => i.symbol === upper)) return;
        write([{ symbol: upper, company: company || upper, addedAt: Date.now() }, ...current]);
    }, []);

    const remove = useCallback((symbol: string) => {
        write(read().filter((i) => i.symbol !== symbol.toUpperCase()));
    }, []);

    return { items, has, add, remove };
}
