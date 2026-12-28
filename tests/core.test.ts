import { describe, expect, test } from 'bun:test';
import { describe as describeValue, errorMessage, formatBytes, parseJson } from '../src/core.ts';

describe('formatBytes', () => {
    test('formats whole bytes without decimals', () => {
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(13)).toBe('13 B');
        expect(formatBytes(1023)).toBe('1023 B');
    });

    test('formats larger sizes with one decimal below 10 units', () => {
        expect(formatBytes(1024)).toBe('1.0 KB');
        expect(formatBytes(1536)).toBe('1.5 KB');
        expect(formatBytes(5 * 1024 ** 2)).toBe('5.0 MB');
        expect(formatBytes(2.5 * 1024 ** 3)).toBe('2.5 GB');
    });

    test('uses whole numbers from 10 units upward and continues to TB', () => {
        expect(formatBytes(10 * 1024)).toBe('10 KB');
        expect(formatBytes(1024 ** 3)).toBe('1.0 GB');
        expect(formatBytes(1024 ** 4)).toBe('1.0 TB');
    });
});

describe('describeValue', () => {
    test('describes null and primitives by type', () => {
        expect(describeValue(null)).toBe('null');
        expect(describeValue('text')).toBe('string');
        expect(describeValue(42)).toBe('number');
        expect(describeValue(true)).toBe('boolean');
        expect(describeValue(undefined)).toBe('undefined');
    });

    test('describes arrays with item count', () => {
        expect(describeValue([])).toBe('array with 0 items');
        expect(describeValue([1, 2, 3])).toBe('array with 3 items');
        expect(describeValue(new Array(1000).fill(0))).toBe('array with 1,000 items');
    });

    test('describes objects with key count', () => {
        expect(describeValue({})).toBe('object with 0 keys');
        expect(describeValue({ a: 1, b: 2 })).toBe('object with 2 keys');
    });
});

describe('parseJson', () => {
    test('parses objects, arrays, and primitives', () => {
        expect(parseJson('{"a":1}')).toEqual({ a: 1 });
        expect(parseJson('[1,2,3]')).toEqual([1, 2, 3]);
        expect(parseJson('null')).toBeNull();
        expect(parseJson('"text"')).toBe('text');
    });

    test('tolerates a leading UTF-8 BOM', () => {
        expect(parseJson('\uFEFF{"a":1}')).toEqual({ a: 1 });
        expect(parseJson('\uFEFF[1,2,3]')).toEqual([1, 2, 3]);
    });

    test('throws on invalid input', () => {
        expect(() => parseJson('{oops')).toThrow();
        expect(() => parseJson('')).toThrow();
        expect(() => parseJson('\uFEFF')).toThrow();
        expect(() => parseJson('{"a":1,}')).toThrow();
    });
});

describe('errorMessage', () => {
    test('uses the message of Error instances', () => {
        expect(errorMessage(new Error('boom'))).toBe('boom');
        expect(errorMessage(new TypeError('bad type'))).toBe('bad type');
    });

    test('stringifies non-Error values', () => {
        expect(errorMessage('plain')).toBe('plain');
        expect(errorMessage(42)).toBe('42');
        expect(errorMessage(null)).toBe('null');
        expect(errorMessage({ message: 'x' })).toBe('[object Object]');
    });
});
