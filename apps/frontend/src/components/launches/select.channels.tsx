'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import { uniqBy } from 'lodash';
import { useClickOutside } from '@mantine/hooks';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { FilterIcon } from '@gitroom/frontend/components/ui/icons';
import { Check } from '@gitroom/frontend/components/launches/tags.component';
import { IntegrationListRow } from '@gitroom/frontend/components/new-launch/picks.socials.component';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';

// fork (marketing_postiz): the providers' display names, for the platform
// filter (e.g. "Instagram (Standalone)" for instagram-standalone)
const useProviderNames = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const { social } = await (await fetch('/integrations')).json();
    return ((social || []) as { identifier: string; name: string }[]).reduce(
      (all, p) => ({ ...all, [p.identifier]: p.name }),
      {} as Record<string, string>
    );
  }, []);
  return useSWR('provider-names', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    fallbackData: {} as Record<string, string>,
  });
};

export const SelectChannels: FC<{
  list?: boolean;
}> = ({ list }) => {
  const { integrations, customer, selectedChannels, setSelectedChannels } =
    useCalendar();
  const t = useT();
  const [pos, setPos] = useState<any>({});
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => {
    if (open) {
      setOpen(false);
    }
  });

  const channels = useMemo(
    () =>
      integrations.filter((i) => !customer || i.customer?.id === customer),
    [integrations, customer]
  );

  const selectedIds = selectedChannels ?? channels.map((c) => c.id);
  const allSelected = channels.every((c) => selectedIds.includes(c.id));

  // fork (marketing_postiz): a platform selects or clears all its channels at
  // once, shown only when there is more than one platform
  const { data: providerNames } = useProviderNames();
  const platforms = useMemo(
    () =>
      uniqBy(channels, (c) => c.identifier).map((c) => {
        const ids = channels
          .filter((p) => p.identifier === c.identifier)
          .map((p) => p.id);
        return {
          identifier: c.identifier,
          name: providerNames?.[c.identifier] || c.identifier,
          ids,
          selected: ids.every((id) => selectedIds.includes(id)),
        };
      }),
    [channels, providerNames, selectedIds]
  );

  const togglePlatform = useCallback(
    (platform: { ids: string[]; selected: boolean }) => () => {
      const next = platform.selected
        ? selectedIds.filter((id) => !platform.ids.includes(id))
        : [...new Set([...selectedIds, ...platform.ids])];
      setSelectedChannels(next.length === channels.length ? null : next);
    },
    [selectedIds, channels]
  );

  const openClose = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }

    const { x, y, height } = ref.current?.getBoundingClientRect();
    setPos({ top: y + height, left: Math.min(x, window.innerWidth - 270) });
    setOpen(true);
  }, [open]);

  const toggleAll = useCallback(() => {
    setSelectedChannels(allSelected ? [] : null);
  }, [allSelected]);

  const toggle = useCallback(
    (id: string) => () => {
      const next = selectedIds.includes(id)
        ? selectedIds.filter((s) => s !== id)
        : [...selectedIds, id];
      setSelectedChannels(next.length === channels.length ? null : next);
    },
    [selectedIds, channels]
  );

  if (channels.length <= 1) {
    return null;
  }

  if (list) {
    // the customers are listed above the channels when there are any
    const hasCustomers =
      uniqBy(integrations, (i) => i?.customer?.id).length > 1;
    return (
      <div className="flex flex-col gap-[4px]">
        {hasCustomers && (
          <div className="text-[14px] font-[600] text-textItemBlur">
            {t('channels', 'Channels')}
          </div>
        )}
        <div
          onClick={toggleAll}
          className="flex items-center gap-[12px] py-[8px] cursor-pointer select-none"
        >
          <div className="flex-1 text-[14px] font-[600]">
            {t('select_all', 'Select all')}
          </div>
          <Check onChange={() => {}} value={allSelected} />
        </div>
        {platforms.length > 1 &&
          platforms.map((platform) => (
            <div
              key={platform.identifier}
              onClick={togglePlatform(platform)}
              className="flex items-center gap-[12px] py-[8px] cursor-pointer select-none"
            >
              <PlatformIcon identifier={platform.identifier} size={24} />
              <div className="flex-1 text-[14px]">
                {platform.name} ({platform.ids.length})
              </div>
              <Check onChange={() => {}} value={platform.selected} />
            </div>
          ))}
        {platforms.length > 1 && (
          <div className="text-[14px] font-[600] text-textItemBlur pt-[8px]">
            {t('channels', 'Channels')}
          </div>
        )}
        {channels.map((p) => (
          <IntegrationListRow
            key={p.id}
            integration={p}
            selected={selectedIds.includes(p.id)}
            onClick={toggle(p.id)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="relative select-none z-[500]" ref={ref}>
      <div
        data-tooltip-id="tooltip"
        data-tooltip-content={t('select_channels_tooltip', 'Select Channels')}
        onClick={openClose}
        className={clsx(
          'relative z-[20] cursor-pointer h-[42px] rounded-[8px] px-[12px] border flex items-center',
          open || !allSelected ? 'border-[#2563EB]' : 'border-newColColor'
        )}
      >
        <FilterIcon />
      </div>
      {open && (
        <div
          style={pos}
          className="flex flex-col fixed py-[12px] bg-newBgColorInner menu-shadow min-w-[250px] max-h-[420px] overflow-y-auto"
        >
          <div className="p-[12px] hover:bg-newBgColor text-[14px] font-[600] flex items-center">
            <Checkbox
              disableForm={true}
              checked={allSelected}
              onChange={toggleAll}
              label={t('select_all', 'Select all')}
            />
          </div>
          {platforms.length > 1 && (
            <>
              <div className="px-[12px] pt-[8px] text-[12px] text-textItemBlur">
                {t('platforms', 'Platforms')}
              </div>
              {platforms.map((platform) => (
                <div
                  key={platform.identifier}
                  className="p-[12px] hover:bg-newBgColor text-[14px] font-[500] flex items-center gap-[10px]"
                >
                  <Checkbox
                    disableForm={true}
                    checked={platform.selected}
                    onChange={togglePlatform(platform)}
                  />
                  <PlatformIcon identifier={platform.identifier} size={24} />
                  <div className="truncate">
                    {platform.name} ({platform.ids.length})
                  </div>
                </div>
              ))}
              <div className="px-[12px] pt-[8px] text-[12px] text-textItemBlur">
                {t('channels', 'Channels')}
              </div>
            </>
          )}
          {channels.map((p) => (
            <div
              key={p.id}
              className="p-[12px] hover:bg-newBgColor text-[14px] font-[500] flex items-center gap-[10px]"
            >
              <Checkbox
                disableForm={true}
                checked={selectedIds.includes(p.id)}
                onChange={toggle(p.id)}
              />
              <img
                className="w-[24px] h-[24px] rounded-full"
                src={p.picture || '/no-picture.jpg'}
                alt=""
              />
              <div className="truncate">{p.name}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
