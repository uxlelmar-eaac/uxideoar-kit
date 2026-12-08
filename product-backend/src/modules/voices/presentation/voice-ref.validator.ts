import { ValidateBy, type ValidationOptions } from 'class-validator';
import { isNarrationVoiceRef } from '../domain/voice-profile';

/** A catalog voice id or a library voice `lib:<uuid>`; ownership is checked when it is used. */
export const IsNarrationVoiceRef = (
  options?: ValidationOptions,
): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isNarrationVoiceRef',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isNarrationVoiceRef(value),
        defaultMessage: () =>
          'voiceId must be a catalog voice or a library voice (lib:<id>)',
      },
    },
    options,
  );
