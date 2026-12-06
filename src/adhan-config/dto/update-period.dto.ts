import { IsString, IsDateString, IsOptional } from 'class-validator';

export class UpdatePeriodDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  /** Partial AdhanSettings JSON; prayer bounds remain in this serialized payload and are validated after parsing. */
  @IsOptional()
  @IsString()
  settings?: string;

  /** Confirmation token from POST /preview */
  @IsString()
  previewId: string;
}
