// High-impact economic events from the free Fair Economy calendar (current week only, no API key).
const CALENDAR_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';

type RawEvent = { title: string; country: string; date: string; impact: string };

export type EventRisk = {
    title: string;
    currency: string;
    time: number; // unix seconds
    minutesAway: number; // negative = already happened
};

// Which currencies move this instrument? Everything quoted in dollars follows the USD calendar.
export function relevantCurrencies(symbol: string): string[] {
    const upper = symbol.toUpperCase();
    const pair = upper.match(/^([A-Z]{3})([A-Z]{3})=X$/);
    if (pair) return [pair[1], pair[2]];

    const single = upper.match(/^([A-Z]{3})=X$/);
    if (single) return ['USD', single[1]];

    return ['USD'];
}

export async function getHighImpactEvents(symbol: string, nowMs = Date.now(), horizonHours = 24): Promise<EventRisk[]> {
    try {
        const res = await fetch(CALENDAR_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Signalist/1.0)' }, next: { revalidate: 3600 } });
        if (!res.ok) return [];
        const events: RawEvent[] = await res.json();
        const currencies = relevantCurrencies(symbol);

        return events
            .filter((e) => e.impact === 'High' && currencies.includes(e.country))
            .map((e) => {
                const time = Math.floor(Date.parse(e.date) / 1000);
                return { title: e.title, currency: e.country, time, minutesAway: Math.round((time * 1000 - nowMs) / 60000) };
            })
            .filter((e) => Number.isFinite(e.time) && e.minutesAway >= -60 && e.minutesAway <= horizonHours * 60)
            .sort((a, b) => a.time - b.time)
            .slice(0, 4);
    } catch {
        return [];
    }
}

// No new entries from 30 minutes before to 60 minutes after a high-impact release
export const inBlackout = (events: EventRisk[]) => events.some((e) => e.minutesAway <= 30 && e.minutesAway >= -60);
