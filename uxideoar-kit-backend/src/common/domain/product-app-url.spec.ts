import { productAppUrl } from './product-app-url';

describe('productAppUrl', () => {
  it('añade /app a la UI base', () => {
    expect(productAppUrl('http://127.0.0.1:3080')).toBe(
      'http://127.0.0.1:3080/app',
    );
  });

  it('no duplica la barra final', () => {
    expect(productAppUrl('http://127.0.0.1:3080/')).toBe(
      'http://127.0.0.1:3080/app',
    );
  });

  it('usa el puerto por defecto si falta la URL', () => {
    expect(productAppUrl(undefined)).toBe('http://127.0.0.1:3080/app');
  });
});
