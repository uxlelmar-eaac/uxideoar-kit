'use client';

import { PASSWORD_POLICY_RULES } from '@/common/api/password-policy';
import styles from './PasswordPolicyHint.module.css';

export interface PasswordPolicyHintProps {
  /** Encabezado de la lista de requisitos. */
  title?: string;
  /** Id para poder enlazarlo desde `aria-describedby` del campo. */
  id?: string;
}

/**
 * Lista visible de requisitos de contraseña.
 *
 * El backend exige 12 caracteres con minúscula, mayúscula, dígito y símbolo;
 * si la UI no lo dice, el usuario solo se entera al recibir un 400. Los textos
 * salen de `common/api/password-policy`, que es el espejo de la política del
 * backend: no se reescriben a mano en cada formulario.
 */
export function PasswordPolicyHint({
  title = 'La contraseña debe cumplir:',
  id,
}: PasswordPolicyHintProps) {
  return (
    <div className={styles.policy} id={id}>
      <p className={styles.title}>{title}</p>
      <ul className={styles.list}>
        {PASSWORD_POLICY_RULES.map(rule => (
          <li key={rule} className={styles.item}>
            {rule}
          </li>
        ))}
      </ul>
    </div>
  );
}
