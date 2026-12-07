export type SizeInput = {
    account: number;
    riskPct: number; // percent of the account risked on the trade
    entry: number;
    stop: number;
    target?: number | null;
    costBps?: number; // per side, basis points of the position value
};

export type SizeResult = {
    valid: boolean;
    reason?: string;
    side: 'long' | 'short';
    units: number;
    positionValue: number;
    positionPct: number; // share of the account
    riskAmount: number; // what is actually lost if the stop is hit (before costs)
    rewardAmount: number | null;
    rr: number | null;
    costAmount: number; // round-trip costs
    breakEvenWinRate: number | null; // win rate needed at this reward-to-risk, ignoring costs
    warnings: string[];
};

const empty = (reason: string, side: 'long' | 'short' = 'long'): SizeResult => ({
    valid: false,
    reason,
    side,
    units: 0,
    positionValue: 0,
    positionPct: 0,
    riskAmount: 0,
    rewardAmount: null,
    rr: null,
    costAmount: 0,
    breakEvenWinRate: null,
    warnings: [],
});

// Fixed-fractional position sizing: lose at most riskPct of the account if the stop is hit.
export function sizePosition({ account, riskPct, entry, stop, target = null, costBps = 0 }: SizeInput): SizeResult {
    if (!(account > 0)) return empty('Enter an account size.');
    if (!(riskPct > 0)) return empty('Enter the percentage you are willing to risk.');
    if (!(entry > 0) || !(stop > 0)) return empty('Enter an entry and a stop price.');
    if (entry === stop) return empty('The stop must differ from the entry.');

    const side = stop < entry ? 'long' : 'short';
    const riskPerUnit = Math.abs(entry - stop);
    const budget = (account * riskPct) / 100;
    const raw = budget / riskPerUnit;
    const units = raw >= 100 ? Math.floor(raw) : Math.floor(raw * 10000) / 10000;

    const positionValue = units * entry;
    const riskAmount = units * riskPerUnit;
    const costAmount = (positionValue * 2 * costBps) / 10000;

    const targetOk = target !== null && (side === 'long' ? target > entry : target < entry);
    const rewardPerUnit = targetOk ? Math.abs((target as number) - entry) : null;
    const rr = rewardPerUnit !== null ? rewardPerUnit / riskPerUnit : null;

    const warnings: string[] = [];
    if (target !== null && !targetOk) warnings.push('The target is on the wrong side of the entry for this trade direction.');
    if (riskPct > 2) warnings.push('Risking more than 1-2% of the account per trade is aggressive.');
    if (positionValue > account) warnings.push('This position is larger than the account, so it needs leverage.');
    else if (positionValue > account * 0.25) warnings.push('One position over 25% of the account is a concentrated bet.');
    if (riskAmount > 0 && costAmount / riskAmount > 0.15) {
        warnings.push(`Costs would take about ${((costAmount / riskAmount) * 100).toFixed(0)}% of the amount you are risking.`);
    }
    if (units === 0) warnings.push('The risk budget is too small for even a minimal position at this stop distance.');

    return {
        valid: true,
        side,
        units,
        positionValue,
        positionPct: (positionValue / account) * 100,
        riskAmount,
        rewardAmount: rewardPerUnit !== null ? units * rewardPerUnit : null,
        rr,
        costAmount,
        breakEvenWinRate: rr !== null ? 1 / (1 + rr) : null,
        warnings,
    };
}
