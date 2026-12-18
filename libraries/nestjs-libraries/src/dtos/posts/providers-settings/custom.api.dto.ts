import { IsOptional, IsString, MaxLength } from 'class-validator';

// Fork (marketing_postiz): settings of the Custom API channel
export class CustomApiDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;
}
