import { calculateTimeToRead } from '../lib/timeToRead';
import { describe, expect, test } from '@jest/globals';

describe('calculateTimeToRead', () => {
  test('returns "0 minutes" for undefined, null, or negative input', () => {
    expect(calculateTimeToRead(undefined)).toBe('0 minutes');
    expect(calculateTimeToRead(null)).toBe('0 minutes');
    expect(calculateTimeToRead(0)).toBe('0 minutes');
    expect(calculateTimeToRead(-50)).toBe('0 minutes');
  });

  test('calculates correct minutes for small word counts', () => {
    // Math.ceil based on 238 wpm
    expect(calculateTimeToRead(200)).toBe('1 minute');
    expect(calculateTimeToRead(238)).toBe('1 minute');
    expect(calculateTimeToRead(240)).toBe('2 minutes');
  });

  test('calculates correct hours and minutes', () => {
    // 60 minutes = 14280 words
    expect(calculateTimeToRead(14280)).toBe('1 hour');
    // 61 minutes = 14518 words
    expect(calculateTimeToRead(14500)).toBe('1 hour 1 minute');
    // 120 minutes = 28560 words
    expect(calculateTimeToRead(28560)).toBe('2 hours');
    expect(calculateTimeToRead(30000)).toBe('2 hours 7 minutes');
  });

  test('calculates days for very large word counts', () => {
    // 24 hours * 60 mins = 1440 minutes = 342,720 words
    expect(calculateTimeToRead(342720)).toBe('1 day');
    // 25 hours 1 min = 1501 minutes = 357,238 words
    expect(calculateTimeToRead(357238)).toBe('1 day 1 hour 1 minute');
    // 48 hours = 2 days
    expect(calculateTimeToRead(685440)).toBe('2 days');
  });

  test('allows custom words per minute', () => {
    expect(calculateTimeToRead(100, 100)).toBe('1 minute');
    expect(calculateTimeToRead(150, 100)).toBe('2 minutes');
    expect(calculateTimeToRead(6000, 100)).toBe('1 hour');
  });
});
