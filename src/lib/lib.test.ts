import { describe, expect, it } from 'vitest';
import { arc, globePath, share } from './globe';
import { fraction, longDate, plural } from './format';

describe('globe', () => {
  it('draws only the near side', () => {
    expect(globePath([[[0, 0], [10, 0]]], 0, 0)).toBe('M0.0 0.0L17.4 0.0');
    expect(globePath([[[180, 0], [170, 0]]], 0, 0)).toBe('');
  });
  it('lifts the pen where a line goes round the back', () => {
    expect(globePath([[[80, 0], [120, 0], [80, 10]]], 0, 0).match(/M/g)).toHaveLength(2);
  });
  it('scales distance to the equator', () => {
    const line = arc(40075, 0);
    expect(line.at(-1)![0] - line[0][0]).toBe(360);
    expect(share(2846)).toBe('7.1%');
    expect(share(4228)).toBe('10.6%');
  });
});

describe('format', () => {
  it('keeps dials within range', () => {
    expect(fraction(585, 1000)).toBe(0.585);
    expect(fraction(1500, 1000)).toBe(1);
    expect(fraction(5, 0)).toBe(0);
  });
  it('writes dates and counts', () => {
    expect(longDate('2026-12-25')).toBe('25 December 2026');
    expect(plural(1, 'county', 'counties')).toBe('1 county');
    expect(plural(7, 'county', 'counties')).toBe('7 counties');
  });
});
