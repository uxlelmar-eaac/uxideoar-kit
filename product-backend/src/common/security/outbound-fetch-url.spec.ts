import {
  assertOutboundFetchUrl,
  isBlockedIpv4,
  OutboundFetchUrlError,
} from './outbound-fetch-url';

describe('assertOutboundFetchUrl', () => {
  it('accepts public https URLs', () => {
    expect(assertOutboundFetchUrl('https://example.com/a')).toBe(
      'https://example.com/a',
    );
  });

  it('rejects credentials and non-http schemes', () => {
    expect(() => assertOutboundFetchUrl('https://u:p@example.com')).toThrow(
      OutboundFetchUrlError,
    );
    expect(() => assertOutboundFetchUrl('ftp://example.com')).toThrow(
      /http or https/,
    );
  });

  it('rejects loopback, private, and metadata hosts', () => {
    expect(() => assertOutboundFetchUrl('http://127.0.0.1/x')).toThrow(
      /cannot be researched/,
    );
    expect(() => assertOutboundFetchUrl('http://192.168.1.1/')).toThrow(
      OutboundFetchUrlError,
    );
    expect(() =>
      assertOutboundFetchUrl('http://169.254.169.254/latest/meta-data/'),
    ).toThrow(OutboundFetchUrlError);
    expect(() => assertOutboundFetchUrl('http://localhost/secret')).toThrow(
      OutboundFetchUrlError,
    );
  });
});

describe('isBlockedIpv4', () => {
  it('flags RFC1918 and loopback', () => {
    expect(isBlockedIpv4('10.0.0.1')).toBe(true);
    expect(isBlockedIpv4('172.16.5.1')).toBe(true);
    expect(isBlockedIpv4('8.8.8.8')).toBe(false);
  });
});
