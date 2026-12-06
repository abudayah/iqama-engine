import { IsOptional, IsString, Matches } from 'class-validator';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ScheduleQueryDto {
  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' })
  date?: string;

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' })
  start_date?: string;

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'Date values must be in YYYY-MM-DD format' })
  end_date?: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_REGEX, { message: 'masjid must be a valid slug' })
  masjid?: string;
}
