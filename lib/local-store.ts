'use client';

import { useSyncExternalStore } from 'react';

// A tiny localStorage-backed store: components re-render when any tab changes the value.
export function createLocalStore<T>(key: string, fallback: T) {
    const listeners = new Set<() => void>();
    let cachedRaw: string | null | undefined;
    let cached: T = fallback;

    const read = (): T => {
        const raw = window.localStorage.getItem(key);
        // useSyncExternalStore needs the same reference until the stored value changes
        if (raw === cachedRaw) return cached;
        cachedRaw = raw;
        try {
            cached = raw ? (JSON.parse(raw) as T) : fallback;
        } catch {
            cached = fallback;
        }
        return cached;
    };

    const write = (value: T) => {
        window.localStorage.setItem(key, JSON.stringify(value));
        listeners.forEach((listener) => listener());
    };

    const subscribe = (listener: () => void) => {
        listeners.add(listener);
        window.addEventListener('storage', listener);
        return () => {
            listeners.delete(listener);
            window.removeEventListener('storage', listener);
        };
    };

    const useStore = () => useSyncExternalStore(subscribe, read, () => fallback);

    return { read, write, useStore };
}
