import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export const GTS_LANGUAGES = [
  'en',
  'ko',
  'ja',
  'es',
  'pt-BR',
  'pl',
  'zh-TW',
  'fil',
] as const;

// Fork (marketing_postiz): settings of the GTS channel. A post goes to the
// member's feed by default, or to the member's blog with a title, an optional
// summary and category, and optionally its Korean edition sent along with it.
export class GtsDto {
  @IsOptional()
  @IsIn(['feed', 'blog'])
  type?: 'feed' | 'blog';

  // required for a blog post, optional for a feed post
  @ValidateIf((o) => o.type === 'blog' || !!o.title)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  summary?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsIn(GTS_LANGUAGES as unknown as string[])
  lang?: string;

  // the Korean edition of a blog post: a title and a body together, checked
  // only while the fields are shown (a blog whose text is not Korean)
  @ValidateIf(
    (o) => o.type === 'blog' && o.lang !== 'ko' && (!!o.koHtml || !!o.koTitle)
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  koTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  koSummary?: string;

  @ValidateIf(
    (o) => o.type === 'blog' && o.lang !== 'ko' && (!!o.koHtml || !!o.koTitle)
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200000)
  koHtml?: string;
}
