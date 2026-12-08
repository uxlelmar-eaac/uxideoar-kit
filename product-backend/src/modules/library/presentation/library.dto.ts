import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  LIBRARY_FOLDER_NAME_MAX,
  LIBRARY_ITEM_LABEL_MAX,
} from '../domain/library-section';

export class CreateLibraryFolderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(LIBRARY_FOLDER_NAME_MAX)
  name!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class UpdateLibraryFolderDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(LIBRARY_FOLDER_NAME_MAX)
  name?: string;

  /** `null` moves the folder to the top level. */
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  parentId?: string | null;
}

export class UpdateLibraryItemDto {
  /** `null` takes the item out of its folder. */
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  folderId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(LIBRARY_ITEM_LABEL_MAX)
  title?: string;
}
