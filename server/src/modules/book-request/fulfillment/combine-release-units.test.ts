import type { ReleaseUnitChoice } from '@bookorbit/types';
import { interpretRelease } from '../../scanner/lib/release-plan';
import { combineReleaseUnits } from './combine-release-units';

function fixture(paths = ['Finale/01.mp3', 'Finale/10.mp3', 'Finale/02.mp3', 'Opening/01.mp3', 'Opening/cover.jpg']) {
  const plan = interpretRelease(paths.map((path) => ({ path, sizeBytes: 10 })));
  const choices: ReleaseUnitChoice[] = plan.units.map((unit, index) => ({
    ...unit,
    index,
    totalFileCount: unit.files.length,
    contentPaths: unit.files.filter((file) => file.role === 'content').map((file) => file.path),
  }));
  return { plan, choices };
}

describe('combineReleaseUnits', () => {
  it('preserves selected part order, natural track order, repeated filenames and sidecars without mutating the plan', () => {
    const { plan, choices } = fixture();
    const before = structuredClone(plan);
    const result = combineReleaseUnits(plan, [choices[1]!, choices[0]!], 'Requested title');
    expect(result).toMatchObject({
      title: 'Requested title',
      directory: '',
      mediaKind: 'audiobook',
      primaryPath: 'Opening/01.mp3',
      contentFileCount: 4,
      sizeBytes: 50,
    });
    expect(result.files.map((file) => [file.path, file.sortOrder])).toEqual([
      ['Opening/01.mp3', 0],
      ['Opening/cover.jpg', null],
      ['Finale/01.mp3', 1],
      ['Finale/02.mp3', 2],
      ['Finale/10.mp3', 3],
    ]);
    expect(plan).toEqual(before);
  });

  it('deduplicates shared artwork and handles unknown sizes', () => {
    const { plan, choices } = fixture();
    const cover = plan.units[1]!.files[1]!;
    cover.sizeBytes = null;
    plan.units[0]!.files.push(cover);
    const result = combineReleaseUnits(plan, choices, 'Title');
    expect(result.files.filter((file) => file.path === cover.path)).toHaveLength(1);
    expect(result.sizeBytes).toBeNull();
  });

  it('supports attempts held before track previews were introduced', () => {
    const { plan, choices } = fixture();
    choices.forEach((choice) => delete choice.contentPaths);
    expect(combineReleaseUnits(plan, choices, 'Title').contentFileCount).toBe(4);
  });

  it.each(['missing', 'ebook', 'count', 'paths'])('rejects a stale or incompatible part: %s', (change) => {
    const { plan, choices } = fixture();
    if (change === 'missing') plan.units.pop();
    if (change === 'ebook') plan.units[0]!.mediaKind = 'ebook';
    if (change === 'count') choices[0]!.contentFileCount++;
    if (change === 'paths') choices[0]!.contentPaths![0] = 'replaced.mp3';
    expect(() => combineReleaseUnits(plan, choices, 'Title')).toThrow();
  });
});
