import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field';
import { Input } from './Input';

describe('Field', () => {
  it('ties the label, hint and error to the control', () => {
    render(
      <Field label="Título" hint="Máximo 80 caracteres" error="Obligatorio" required>
        {control => <input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText('Título', { exact: false });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Máximo 80 caracteres Obligatorio');
  });

  it('keeps a visually hidden label accessible', () => {
    render(
      <Field label="Buscar" hideLabel>
        {control => <input {...control} />}
      </Field>,
    );
    expect(screen.getByRole('textbox', { name: 'Buscar' })).toBeInTheDocument();
  });
});

describe('Input', () => {
  it('is valid without an error and renders its trailing element', () => {
    render(<Input label="Contraseña" type="password" trailing={<button type="button">Ver</button>} />);
    const input = screen.getByLabelText('Contraseña');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('button', { name: 'Ver' })).toBeInTheDocument();
  });
});
