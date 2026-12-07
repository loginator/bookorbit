import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsInt, Min } from 'class-validator';
import type { CombineReleaseUnitsPayload } from '@bookorbit/types';

export class CombineReleaseUnitsDto implements CombineReleaseUnitsPayload {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2_000)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  unitIndices!: number[];
}
