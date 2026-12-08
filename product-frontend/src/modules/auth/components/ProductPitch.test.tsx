import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { productPitchCopy } from '../i18n/productPitch.es';
import ProductPitch from './ProductPitch';

describe('ProductPitch', () => {
  it('says what the app does and links the legal pages', () => {
    render(<ProductPitch />);
    expect(screen.getByRole('heading', { name: 'Uxideoar' })).toBeInTheDocument();
    expect(screen.getByText(productPitchCopy.invitation)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Términos' })).toHaveAttribute('href', '/terminos');
    expect(screen.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', '/privacidad');
  });
});
