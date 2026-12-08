import { ValidationPipe } from '@nestjs/common';

/**
 * The global body pipe: whitelists DTO fields and converts query and body values to the
 * declared types.
 *
 * Careful with implicit conversion: for an array field without `@Type`, class-transformer
 * uses the reflected type (`Array`) as the element type, so each object inside becomes an
 * empty array (`[{ id: 'b1' }]` arrives as `[[]]`). Arrays of objects that the service
 * validates itself must declare `@Type(() => Object)`; typed ones use `@ValidateNested()`
 * with their DTO. Primitive arrays (`string[]`, `number[]`) are not affected.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
  });
}
