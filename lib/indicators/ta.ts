// Technical-analysis primitives that follow TradingView's Pine Script semantics
// (NaN stands for Pine's `na`).

const isNa = Number.isNaN;

export function sma(src: number[], len: number): number[] {
    return src.map((_, i) => {
        if (i < len - 1) return NaN;
        let sum = 0;
        for (let k = i - len + 1; k <= i; k++) {
            if (isNa(src[k])) return NaN;
            sum += src[k];
        }
        return sum / len;
    });
}

// Pine's ema seeds with the first source value
export function ema(src: number[], len: number): number[] {
    const alpha = 2 / (len + 1);
    const out: number[] = [];
    src.forEach((value, i) => {
        const prev = i > 0 ? out[i - 1] : NaN;
        if (isNa(value)) out.push(NaN);
        else out.push(isNa(prev) ? value : alpha * value + (1 - alpha) * prev);
    });
    return out;
}

// Wilder's moving average; seeds with an sma once `len` valid values exist
export function rma(src: number[], len: number): number[] {
    const alpha = 1 / len;
    const seed = sma(src, len);
    const out: number[] = [];
    src.forEach((value, i) => {
        const prev = i > 0 ? out[i - 1] : NaN;
        if (isNa(prev)) out.push(seed[i]);
        else if (isNa(value)) out.push(NaN);
        else out.push(alpha * value + (1 - alpha) * prev);
    });
    return out;
}

// handleNa = true mirrors ta.tr(true): the first bar uses high - low
export function trueRange(h: number[], l: number[], c: number[], handleNa = true): number[] {
    return h.map((high, i) => {
        if (i === 0) return handleNa ? high - l[i] : NaN;
        return Math.max(high - l[i], Math.abs(high - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    });
}

export function atr(h: number[], l: number[], c: number[], len: number): number[] {
    return rma(trueRange(h, l, c, true), len);
}

export function crossover(a: number[], b: number[], i: number): boolean {
    return i > 0 && a[i] > b[i] && a[i - 1] <= b[i - 1];
}

export function crossunder(a: number[], b: number[], i: number): boolean {
    return i > 0 && a[i] < b[i] && a[i - 1] >= b[i - 1];
}

// Same algorithm as ta.supertrend. `dir` follows Pine: -1 = uptrend, 1 = downtrend.
export function supertrend(h: number[], l: number[], c: number[], factor: number, atrLen: number) {
    const a = atr(h, l, c, atrLen);
    const upper: number[] = [];
    const lower: number[] = [];
    const line: number[] = [];
    const dir: number[] = [];

    for (let i = 0; i < c.length; i++) {
        const src = (h[i] + l[i]) / 2;
        let ub = src + factor * a[i];
        let lb = src - factor * a[i];

        const prevLb = i > 0 && !isNa(lower[i - 1]) ? lower[i - 1] : 0;
        const prevUb = i > 0 && !isNa(upper[i - 1]) ? upper[i - 1] : 0;
        const prevClose = i > 0 ? c[i - 1] : NaN;

        lb = lb > prevLb || prevClose < prevLb ? lb : prevLb;
        ub = ub < prevUb || prevClose > prevUb ? ub : prevUb;

        let direction: number;
        if (i === 0 || isNa(a[i - 1])) direction = 1;
        else if (line[i - 1] === prevUb) direction = c[i] > ub ? -1 : 1;
        else direction = c[i] < lb ? 1 : -1;

        upper.push(ub);
        lower.push(lb);
        dir.push(direction);
        line.push(direction === -1 ? lb : ub);
    }

    return { line, dir };
}

function fixnan(src: number[]): number[] {
    let last = NaN;
    return src.map((v) => {
        if (!isNa(v)) last = v;
        return last;
    });
}

// Same algorithm as ta.dmi
export function dmi(h: number[], l: number[], c: number[], diLen: number, adxSmooth: number) {
    const up = h.map((v, i) => (i === 0 ? NaN : v - h[i - 1]));
    const down = l.map((v, i) => (i === 0 ? NaN : l[i - 1] - v));
    const plusDM = up.map((u, i) => (isNa(u) ? NaN : u > down[i] && u > 0 ? u : 0));
    const minusDM = down.map((d, i) => (isNa(d) ? NaN : d > up[i] && d > 0 ? d : 0));

    const trur = rma(trueRange(h, l, c, false), diLen);
    const plusRma = rma(plusDM, diLen);
    const minusRma = rma(minusDM, diLen);
    const plus = fixnan(plusRma.map((v, i) => (100 * v) / trur[i]));
    const minus = fixnan(minusRma.map((v, i) => (100 * v) / trur[i]));

    const ratio = plus.map((p, i) => {
        const sum = p + minus[i];
        return Math.abs(p - minus[i]) / (sum === 0 ? 1 : sum);
    });
    const adx = rma(ratio, adxSmooth).map((v) => 100 * v);

    return { plus, minus, adx };
}
