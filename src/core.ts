export type StatusState = 'idle' | 'busy' | 'success' | 'error';

export const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

export const formatBytes = (bytes: number): string => {
    let value = bytes;
    let unit = 'B';
    for (const next of ['KB', 'MB', 'GB', 'TB']) {
        if (value < 1024) break;
        value /= 1024;
        unit = next;
    }
    const rounded = unit === 'B' ? String(value) : value.toFixed(value < 10 ? 1 : 0);
    return `${rounded} ${unit}`;
};

export const describe = (value: unknown): string => {
    if (value === null) return 'null';
    if (Array.isArray(value)) return `array with ${value.length.toLocaleString('en-US')} items`;
    if (typeof value === 'object') {
        return `object with ${Object.keys(value).length.toLocaleString('en-US')} keys`;
    }
    return typeof value;
};

export const parseJson = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ''));
