import { accessInvitation } from './access-invitation';

describe('accessInvitation', () => {
  it('includes the login link, the email and the temporary password', () => {
    const html = accessInvitation({ email: 'ana@example.com', name: 'Ana', temporaryPassword: 'Temp1!Aa' });

    expect(html).toContain('Hola Ana');
    expect(html).toMatch(/href="https?:\/\/[^"]+\/login"/);
    expect(html).toContain('ana@example.com');
    expect(html).toContain('Temp1!Aa');
  });

  it('escapes what it interpolates', () => {
    const html = accessInvitation({
      email: 'ana@example.com',
      name: '<script>x</script>',
      temporaryPassword: 'a<b>"c',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('a&lt;b&gt;&quot;c');
  });
});
