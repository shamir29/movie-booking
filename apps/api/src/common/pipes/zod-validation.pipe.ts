import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { z, ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform {
  private readonly strictSchema: ZodSchema<T>;

  constructor(private readonly schema: ZodSchema<T>) {
    this.strictSchema =
      schema instanceof z.ZodObject
        ? (schema.strict() as unknown as ZodSchema<T>)
        : schema;
  }

  transform(value: unknown): T {
    const parsed = this.strictSchema.safeParse(value);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: {
          ...flattened.fieldErrors,
          ...(flattened.formErrors.length > 0
            ? { _form: flattened.formErrors }
            : {}),
        },
      });
    }
    return parsed.data;
  }
}