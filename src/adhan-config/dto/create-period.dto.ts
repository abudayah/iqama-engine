import { IsString, IsDateString } from 'class-validator';

export class CreatePeriodDto {
  @IsString()
  label: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  /** Partial AdhanSettings JSON — includes per-prayer notBefore/notAfter bounds, validated after parsing by AdhanConfigValidator. */
  @IsString()
  settings: string;

  /** Confirmation token from POST /preview */
  @IsString()
  previewId: string;
}
