import { IsDateString } from 'class-validator';

// fork (marketing_postiz): the calendar range of the channels' own posts
export class ExternalPostsDto {
  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}
