import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  SEARCH_ENGINE_IDS,
  type SearchEngineId,
  type SearchHitOrigin,
} from '../infrastructure/search/search-engine';

const HIT_ORIGINS: readonly SearchHitOrigin[] = [
  'wikipedia',
  'duckduckgo',
  'searxng',
  'tavily',
];

export class CreateResearchDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  question!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}

export class UpdateResearchDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  question?: string;

  /** Validated against the brief schema by the service. */
  @IsOptional()
  @IsObject()
  brief?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  chosenAngleId?: string | null;
}

export class AddSourceDto {
  /** A link, a YouTube link or a note. */
  @IsString()
  @MinLength(1)
  @MaxLength(60_000)
  input!: string;
}

export class UpdateSourceDto {
  @IsBoolean()
  included!: boolean;
}

export class SearchDto {
  @IsString()
  @MinLength(1)
  @MaxLength(400)
  query!: string;

  @IsOptional()
  @IsIn(SEARCH_ENGINE_IDS)
  engine?: SearchEngineId;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(15)
  limit?: number;

  @IsOptional()
  @Matches(/^[a-z]{2}$/)
  language?: string;
}

export class SearchHitDto {
  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @Matches(/^https?:\/\//)
  @MaxLength(2048)
  url!: string;

  @IsIn(HIT_ORIGINS)
  origin!: SearchHitOrigin;

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  content?: string;
}

export class AddHitsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(15)
  @ValidateNested({ each: true })
  @Type(() => SearchHitDto)
  hits!: SearchHitDto[];
}

export class AskDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  question!: string;
}

export class LinkProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  projectId!: string;
}
