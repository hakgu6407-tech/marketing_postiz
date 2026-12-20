'use client';

// fork (marketing_postiz): posts the channels' accounts made on their own
// services (e.g. a blog's scheduled posts), shown read only in the calendar.
// They are never stored or published by Postiz: a click opens them on the
// service.

import { FC, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import { ExternalPost } from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';

type ExternalPostsResponse = Array<{
  integrationId: string;
  posts: ExternalPost[];
  error?: 'reconnect' | 'failed';
}>;

const useExternalPostsData = () => {
  const fetch = useFetch();
  const { startDate, endDate, display } = useCalendar();

  const params = useMemo(
    () =>
      new URLSearchParams({
        startDate: newDayjs(startDate).startOf('day').utc().format(),
        endDate: newDayjs(endDate).endOf('day').utc().format(),
      }).toString(),
    [startDate, endDate]
  );

  // the dates are moved to the user's timezone once here, not in every cell
  const load = useCallback(async () => {
    const data = (await (
      await fetch(`/integrations/external-posts?${params}`)
    ).json()) as ExternalPostsResponse;

    return (Array.isArray(data) ? data : []).flatMap((channel) =>
      (channel.posts || []).map((post) => ({
        integrationId: channel.integrationId,
        post,
        date: fromUtc(post.publishAt),
      }))
    );
  }, [params]);

  return useSWR(display !== 'list' ? `external-posts-${params}` : null, load, {
    refreshInterval: 300000,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });
};

// the external posts of the channels in view: the customer and the channel
// filters apply to them like to the calendar's own posts
export const useExternalPosts = () => {
  const { data } = useExternalPostsData();
  const { integrations, customer, selectedChannels } = useCalendar();

  return useMemo(
    () =>
      (data || []).flatMap((item) => {
        const integration = integrations.find(
          (p) => p.id === item.integrationId
        );
        if (
          !integration ||
          (customer && integration.customer?.id !== customer) ||
          (selectedChannels && !selectedChannels.includes(integration.id))
        ) {
          return [];
        }
        return [{ post: item.post, date: item.date, integration }];
      }),
    [data, integrations, customer, selectedChannels]
  );
};

// the external posts of one calendar cell
export const useExternalPostsForCell = (getDate: dayjs.Dayjs) => {
  const all = useExternalPosts();
  const { display } = useCalendar();

  return useMemo(() => {

    if (display === 'week') {
      const start = getDate.startOf('hour').valueOf();
      const end = getDate.endOf('hour').valueOf();
      return all.filter(
        (p) => p.date.valueOf() >= start && p.date.valueOf() < end
      );
    }

    const format = display === 'day' ? 'YYYY-MM-DD HH:mm' : 'DD/MM/YYYY';
    const cell = getDate.format(format);
    return all.filter((p) => p.date.format(format) === cell);
  }, [all, display, getDate]);
};

export const ExternalCalendarItem: FC<{
  post: ExternalPost;
  date: dayjs.Dayjs;
  integration: { name: string; picture?: string | null };
  display: 'day' | 'week' | 'month';
}> = ({ post, date, integration, display }) => {
  const t = useT();
  const label =
    post.status === 'scheduled'
      ? t('external_post_scheduled', 'Scheduled')
      : t('external_post_published', 'Published');
  const hiddenLabel =
    post.hiddenReason === 'post'
      ? t('external_post_hidden_review', 'Hidden by review')
      : post.hiddenReason === 'category'
      ? t('external_post_hidden_category', 'Category hidden')
      : post.hiddenReason === 'blog'
      ? t('external_post_hidden_blog', 'Blog not public')
      : t('external_post_hidden', 'Hidden');
  const tooltip = [
    `${integration.name} · ${label}`,
    post.hidden ? hiddenLabel : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      onClick={() => window.open(post.url, '_blank', 'noopener,noreferrer')}
      data-tooltip-id="tooltip"
      data-tooltip-content={tooltip}
      className={clsx(
        'w-full flex flex-col cursor-pointer rounded-[10px] border border-dashed border-textColor/40 hover:border-textColor/80',
        post.hidden && 'opacity-50'
      )}
    >
      <div
        className={clsx(
          'text-textColor/80 text-[11px] h-[22px] flex items-center justify-center gap-[4px] px-[5px] truncate',
          display === 'month' && 'mobile:hidden'
        )}
      >
        {integration.name} · {label}
      </div>
      <div
        className={clsx(
          'flex gap-[5px] p-[6px] pt-0 text-[13px] text-textColor',
          display === 'month' && 'mobile:p-[4px] mobile:justify-center'
        )}
      >
        <img
          className="w-[20px] h-[20px] rounded-[8px] shrink-0"
          src={integration.picture || '/no-picture.jpg'}
          alt=""
        />
        <div
          className={clsx(
            'flex-1 truncate text-start',
            display === 'month' && 'mobile:hidden'
          )}
        >
          {post.title}
        </div>
        {display !== 'month' && (
          <div className="text-textColor/50 text-[12px] whitespace-nowrap">
            {date.format(isUSCitizen() ? 'hh:mm A' : 'HH:mm')}
          </div>
        )}
      </div>
    </div>
  );
};
