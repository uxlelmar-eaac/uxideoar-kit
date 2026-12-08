import { Prisma } from '@prisma/client';
import {
  LIBRARY_FOLDER_MODELS,
  LIBRARY_FOLDER_OMIT,
  MODELS_BORN_WITH_FOLDER,
  PRISMA_DEFAULT_OMIT,
} from './library-folder-omit';

describe('LIBRARY_FOLDER_OMIT', () => {
  const modelsWithFolder = Prisma.dmmf.datamodel.models
    .filter(model =>
      model.fields.some(
        field => field.name === 'folder' && field.type === 'LibraryFolder',
      ),
    )
    .map(model => model.name.charAt(0).toLowerCase() + model.name.slice(1))
    .sort();

  it('covers every model filed in library folders', () => {
    expect(
      [...LIBRARY_FOLDER_MODELS, ...MODELS_BORN_WITH_FOLDER].sort(),
    ).toEqual(modelsWithFolder);
  });

  it('leaves only folderId out of the default selection', () => {
    for (const model of LIBRARY_FOLDER_MODELS)
      expect(LIBRARY_FOLDER_OMIT[model]).toEqual({ folderId: true });
  });

  it('also leaves the subtitle link columns out of videos and kits', () => {
    expect(PRISMA_DEFAULT_OMIT.video).toEqual({
      folderId: true,
      subtitleStyleId: true,
      subtitleRanges: true,
      subtitleBurn: true,
    });
    expect(PRISMA_DEFAULT_OMIT.brandKit).toEqual({
      folderId: true,
      subtitleStyleId: true,
    });
    expect(PRISMA_DEFAULT_OMIT.script).toEqual({ folderId: true });
  });
});
