'use client';

import { FC, useEffect, useState } from 'react';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { Textarea } from '@gitroom/react/form/textarea';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  GtsDto,
  GTS_LANGUAGES,
} from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/gts.dto';

// Fork (marketing_postiz): the member's blog categories, from GTS
const GtsCategorySelect: FC<{
  name: string;
  onChange: (event: { target: { value: string; name: string } }) => void;
}> = (props) => {
  const { onChange, name } = props;
  const t = useT();
  const customFunc = useCustomProviderFunction();
  const { getValues } = useSettings();
  const [loaded, setLoaded] = useState(false);
  const [categories, setCategories] = useState<
    { id: string; name: string; visible: boolean }[]
  >([]);
  const [current, setCurrent] = useState<string | undefined>();

  useEffect(() => {
    customFunc.get('blogCategories').then((data) => {
      setCategories(Array.isArray(data) ? data : []);
      setLoaded(true);
    });
    setCurrent(getValues()[name]);
  }, []);

  if (!loaded) {
    return null;
  }

  if (!categories.length) {
    return (
      <div className="text-[14px] text-textItemBlur">
        {t(
          'gts_no_categories',
          'No blog categories: the post goes uncategorized. A member without an approved GTS blog cannot post to the blog.'
        )}
      </div>
    );
  }

  return (
    <Select
      name={name}
      label={t('gts_blog_category', 'Category (optional)')}
      value={current}
      onChange={(event) => {
        setCurrent(event.target.value);
        onChange(event);
      }}
    >
      <option value="">{t('gts_uncategorized', 'Uncategorized')}</option>
      {categories.map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
          {category.visible ? '' : ` (${t('gts_hidden', 'hidden')})`}
        </option>
      ))}
    </Select>
  );
};

// Fork (marketing_postiz): a GTS post goes to the feed, or to the blog with
// its title, summary, category and optional Korean edition
const GtsSettings = () => {
  const t = useT();
  const form = useSettings();
  const type = form.watch('type');
  const lang = form.watch('lang');

  return (
    <div className="flex flex-col gap-[12px]">
      <Select
        label={t('gts_post_type', 'Post to')}
        {...form.register('type', { value: 'feed' })}
      >
        <option value="feed">{t('gts_feed', 'Feed')}</option>
        <option value="blog">{t('gts_blog', 'Blog')}</option>
      </Select>

      {type !== 'blog' ? (
        <>
          <Input
            label={t('gts_title_optional', 'Title (optional)')}
            {...form.register('title')}
          />
          <Input
            label={t('gts_topic_optional', 'Category (optional)')}
            {...form.register('category')}
          />
        </>
      ) : (
        <>
          <div className="text-[14px] text-textItemBlur">
            {t(
              'gts_blog_hint',
              'The first image is the cover, the other images are added under the text.'
            )}
          </div>
          <Input label={t('gts_title', 'Title')} {...form.register('title')} />
          <Input
            label={t('gts_summary', 'Summary (optional)')}
            {...form.register('summary')}
          />
          <GtsCategorySelect {...form.register('categoryId')} />
          <Select
            label={t('gts_language', 'Language of the text')}
            {...form.register('lang', { value: 'en' })}
          >
            {GTS_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
          {lang !== 'ko' && (
            <>
              <div className="text-[14px] font-[600] pt-[8px]">
                {t('gts_korean_edition', 'Korean edition (optional)')}
              </div>
              <Input
                label={t('gts_ko_title', 'Korean title')}
                {...form.register('koTitle')}
              />
              <Input
                label={t('gts_ko_summary', 'Korean summary (optional)')}
                {...form.register('koSummary')}
              />
              <Textarea
                label={t('gts_ko_html', 'Korean text (HTML)')}
                {...form.register('koHtml')}
              />
            </>
          )}
        </>
      )}
    </div>
  );
};

export default withProvider({
  comments: false,
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: GtsSettings,
  CustomPreviewComponent: undefined,
  dto: GtsDto,
  maximumCharacters: 200000,
});
