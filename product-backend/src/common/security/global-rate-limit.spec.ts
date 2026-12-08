import {
  DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE,
  globalRateLimitPerMinute,
} from './global-rate-limit';

describe('globalRateLimitPerMinute', () => {
  it('leaves room for a normal browsing session by default', () => {
    expect(globalRateLimitPerMinute({})).toBe(
      DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE,
    );
    expect(DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE).toBeGreaterThanOrEqual(300);
  });

  it('reads RATE_LIMIT_PER_MINUTE when it is a positive integer', () => {
    expect(globalRateLimitPerMinute({ RATE_LIMIT_PER_MINUTE: ' 120 ' })).toBe(
      120,
    );
  });

  it.each(['0', '-5', '1.5', 'abc', ''])(
    'falls back to the default for %p',
    value => {
      expect(globalRateLimitPerMinute({ RATE_LIMIT_PER_MINUTE: value })).toBe(
        DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE,
      );
    },
  );
});
