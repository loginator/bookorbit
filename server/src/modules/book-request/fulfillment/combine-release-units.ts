import { BadRequestException } from '@nestjs/common';
import type { ReleaseUnitChoice } from '@bookorbit/types';
import type { ReleasePlan, ReleasePlanFile, ReleaseUnit } from '../../scanner/lib/release-plan';
import { posix } from 'path';

export type CombinedReleaseUnit = ReleaseUnit & { destinationPaths: Map<string, string> };

export function combineReleaseUnits(plan: ReleasePlan, choices: ReleaseUnitChoice[], title: string): CombinedReleaseUnit {
  const files = new Map<string, ReleasePlanFile>();
  const destinationPaths = new Map<string, string>();
  const units = new Map(plan.units.map((unit) => [unit.primaryPath, unit]));
  let trackCount = 0;
  for (const [part, choice] of choices.entries()) {
    const unit = units.get(choice.primaryPath);
    if (!unit || unit.mediaKind !== 'audiobook') throw new BadRequestException('A selected audiobook part is no longer in this download');
    const content = unit.files.filter((file) => file.role === 'content');
    if (
      content.length !== choice.contentFileCount ||
      (choice.contentPaths && content.some((file, index) => file.path !== choice.contentPaths![index]))
    ) {
      throw new BadRequestException('The tracks in a selected part have changed. Review the download again before importing');
    }
    for (const [index, file] of unit.files.entries()) {
      if (files.has(file.path)) continue;
      files.set(file.path, { ...file, sortOrder: file.role === 'content' ? trackCount++ : null });
      // Recognized disc folders and numbered names preserve the chosen order after a library rescan.
      destinationPaths.set(file.path, `Disc ${part + 1}/${String(index + 1).padStart(4, '0')}-${posix.basename(file.path)}`);
    }
  }
  const combined = [...files.values()];
  return {
    mediaKind: 'audiobook',
    title,
    directory: '',
    destinationPaths,
    primaryPath: choices[0]!.primaryPath,
    files: combined,
    contentFileCount: trackCount,
    sizeBytes: combined.some((file) => file.sizeBytes === null) ? null : combined.reduce((sum, file) => sum + file.sizeBytes!, 0),
  };
}
