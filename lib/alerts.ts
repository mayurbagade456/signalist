export type PriceAlert = {
    id: string;
    symbol: string;
    name: string;
    direction: 'above' | 'below';
    target: number;
    createdAt: number;
    triggeredAt?: number;
    triggeredPrice?: number;
};

export const isTriggered = (alert: Pick<PriceAlert, 'direction' | 'target'>, price: number) =>
    alert.direction === 'above' ? price >= alert.target : price <= alert.target;

// Pick the side from where the target sits relative to the current price
export const directionFor = (target: number, currentPrice: number): PriceAlert['direction'] =>
    target >= currentPrice ? 'above' : 'below';

export const describeAlert = (alert: Pick<PriceAlert, 'direction' | 'target'>) =>
    `${alert.direction === 'above' ? 'rises to' : 'falls to'} ${alert.target.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
