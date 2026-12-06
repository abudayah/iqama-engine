import {
  IsString,
  IsDateString,
  IsOptional,
  IsInt,
  Min,
} from 'class-validator';

export class PreviewDto {
  /** Full or partial AdhanSettings JSON — includes per-prayer notBefore/notAfter bounds, validated after parsing by AdhanConfigValidator. */
  @IsString()
  settings: string;

  /** Whether this is a 'version' or 'period' draft */
  @IsString()
  type: 'version' | 'period';

  /** For version preview: proposed effectiveFrom date */
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  /** For period preview: start of the date range */
  @IsOptional()
  @IsDateString()
  periodStartDate?: string;

  /** For period preview: end of the date range */
  @IsOptional()
  @IsDateString()
  periodEndDate?: string;

  /** For period update preview: existing period ID being replaced */
  @IsOptional()
  @IsInt()
  @Min(1)
  periodId?: number;
}
