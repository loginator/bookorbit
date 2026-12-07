import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CombineReleaseUnitsDto } from './combine-release-units.dto';

describe('CombineReleaseUnitsDto', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const metadata = { type: 'body' as const, metatype: CombineReleaseUnitsDto };

  it('accepts distinct indices in the supplied playback order', async () => {
    await expect(pipe.transform({ unitIndices: [5, 0, 3] }, metadata)).resolves.toEqual({ unitIndices: [5, 0, 3] });
  });

  it.each([
    {},
    { unitIndices: null },
    { unitIndices: '0,1' },
    { unitIndices: [] },
    { unitIndices: [0] },
    { unitIndices: [0, 0] },
    { unitIndices: [-1, 0] },
    { unitIndices: [0, 1.5] },
    { unitIndices: ['0', '1'] },
    { unitIndices: [null, 1] },
    { unitIndices: [0, 1], primaryPath: '../other-user/file.mp3' },
    { unitIndices: Array.from({ length: 2_001 }, (_, index) => index) },
  ])('rejects invalid or unbounded input: %j', async (payload) => {
    await expect(pipe.transform(payload, metadata)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts the scan bound', async () => {
    const payload = { unitIndices: Array.from({ length: 2_000 }, (_, index) => index) };
    await expect(pipe.transform(payload, metadata)).resolves.toEqual(payload);
  });
});
