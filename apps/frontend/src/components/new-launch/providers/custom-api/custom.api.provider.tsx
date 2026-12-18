'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { Input } from '@gitroom/react/form/input';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { CustomApiDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/custom.api.dto';

// Fork (marketing_postiz): settings of the Custom API channel
const CustomApiSettings = () => {
  const form = useSettings();

  return (
    <>
      <Input label="Title (optional)" {...form.register('title')} />
      <Input label="Category (optional)" {...form.register('category')} />
    </>
  );
};

export default withProvider({
  comments: false,
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: CustomApiSettings,
  CustomPreviewComponent: undefined,
  dto: CustomApiDto,
  maximumCharacters: 100000,
});
