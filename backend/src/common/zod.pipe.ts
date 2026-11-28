import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Kiểm tra body/query bằng schema Zod: @Body(new ZodPipe(schema)) */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first?.path.join('.');
      throw new BadRequestException({
        statusCode: 400,
        message: field ? `${field}: ${first.message}` : (first?.message ?? 'Dữ liệu không hợp lệ'),
        issues: result.error.issues,
      });
    }
    return result.data;
  }
}
