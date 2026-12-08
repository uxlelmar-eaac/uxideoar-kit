import { isSelfRegistrationEnabled } from './registration.policy';

describe('isSelfRegistrationEnabled', () => {
  it('is off when the variable is missing or empty', () => {
    expect(isSelfRegistrationEnabled(undefined)).toBe(false);
    expect(isSelfRegistrationEnabled('')).toBe(false);
  });

  it('is off for any value other than true', () => {
    expect(isSelfRegistrationEnabled('false')).toBe(false);
    expect(isSelfRegistrationEnabled('1')).toBe(false);
    expect(isSelfRegistrationEnabled('yes')).toBe(false);
  });

  it('is on only for true, ignoring case and spaces', () => {
    expect(isSelfRegistrationEnabled('true')).toBe(true);
    expect(isSelfRegistrationEnabled(' TRUE ')).toBe(true);
  });
});
