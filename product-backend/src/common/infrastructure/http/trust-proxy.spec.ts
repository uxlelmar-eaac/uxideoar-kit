import { DEFAULT_TRUST_PROXY, trustProxySetting } from './trust-proxy';

describe('trustProxySetting', () => {
  it('trusts only loopback when nothing is configured', () => {
    expect(trustProxySetting(undefined)).toBe(DEFAULT_TRUST_PROXY);
    expect(trustProxySetting('  ')).toBe(DEFAULT_TRUST_PROXY);
  });

  it('passes address lists through for Express to compile', () => {
    expect(trustProxySetting('loopback, uniquelocal')).toBe(
      'loopback, uniquelocal',
    );
  });

  it('turns a bare number into a hop count', () => {
    expect(trustProxySetting('2')).toBe(2);
  });
});
