import {
  AuthTokenDetails,
  ExternalPost,
  MediaContent,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import {
  BadBody,
  RefreshToken,
  SocialAbstract,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import dayjs from 'dayjs';
import { Integration } from '@prisma/client';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import { CustomApiDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/custom.api.dto';
import { getSsrfSafeDispatcher } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { createHash } from 'crypto';

// every media item arrives typed 'image', so a video is told apart by its path
export const IMAGE_PATH = /\.(png|jpe?g|gif|webp)(\?.*)?$/i;

// Fork (marketing_postiz): a channel for any in-house service that accepts
// posts over HTTP. The admin connecting it gives the service a name, the URL
// that creates a post, an optional URL that returns the account's profile and
// the account's API key. The service receives:
//   POST {postUrl}
//   Authorization: Bearer {apiKey}
//   Idempotency-Key: {post id}
//   { id, title, content, html, images: [{ url, alt }], category }
// and answers 200 or 201 with { id, url }.
// With a posts list URL, the calendar also shows the account's own posts:
//   GET {listUrl}?from=<ISO>&to=<ISO>  (to excluded, at most 62 days)
//   -> { posts: [{ id, type, title, url, status, publishAt, hidden, hiddenReason }] }
export type CustomField = {
  key: string;
  label: string;
  validation: string;
  type: 'text' | 'password';
  hint?: string;
  optional?: boolean;
};

export type CustomApiCredentials = {
  channelName: string;
  postUrl: string;
  profileUrl?: string;
  logoUrl?: string;
  listUrl?: string;
  apiKey: string;
};

const LIST_MAX_DAYS = 62;

const URL_VALIDATION = `/^https?:\\/\\/[^\\s]+$/`;

export class CustomApiProvider
  extends SocialAbstract
  implements SocialProvider
{
  identifier = 'custom-api';
  name = 'Custom API';
  isBetweenSteps = false;
  editor = 'html' as const;
  scopes = [] as string[];
  adminOnly = true;
  dto = CustomApiDto;
  maxLength() {
    return 100000;
  }

  async generateAuthUrl() {
    const state = makeSecureId(6);
    return {
      url: state,
      codeVerifier: makeSecureId(10),
      state,
    };
  }

  async refreshToken(refreshToken: string): Promise<AuthTokenDetails> {
    return {
      refreshToken: '',
      expiresIn: 0,
      accessToken: '',
      id: '',
      name: '',
      picture: '',
      username: '',
    };
  }

  // The service answers errors as { code, message }: show its message, and
  // ask for a reconnect only when it rejects the API key
  override handleErrors(
    body: string,
    status: number
  ):
    | { type: 'refresh-token' | 'bad-body' | 'retry'; value: string }
    | undefined {
    let message = '';
    try {
      message = JSON.parse(body)?.message || '';
    } catch (err) {
      // not a JSON error body
    }

    if (status === 401) {
      return {
        type: 'refresh-token',
        value: message || 'The service rejected the API key',
      };
    }

    if (message && status >= 400 && status < 500 && status !== 429) {
      return { type: 'bad-body', value: message };
    }

    return undefined;
  }

  async customFields(): Promise<CustomField[]> {
    return [
      {
        key: 'channelName',
        label: 'Channel name',
        validation: `/^.{1,60}$/`,
        type: 'text' as const,
        hint: 'Shown in the channel list, e.g. GTS',
      },
      {
        key: 'postUrl',
        label: 'Post URL',
        validation: URL_VALIDATION,
        type: 'text' as const,
        hint: 'POST endpoint that creates a post',
      },
      {
        key: 'profileUrl',
        label: 'Profile URL (optional)',
        validation: `/^(|https?:\\/\\/[^\\s]+)$/`,
        type: 'text' as const,
        hint: 'GET endpoint that returns { id, name, avatarUrl, username }',
        optional: true,
      },
      {
        key: 'listUrl',
        label: 'Posts list URL (optional)',
        validation: `/^(|https?:\\/\\/[^\\s]+)$/`,
        type: 'text' as const,
        hint: 'GET endpoint listing the account posts, shown in the calendar',
        optional: true,
      },
      {
        key: 'logoUrl',
        label: 'Logo URL (optional)',
        validation: `/^(|https?:\\/\\/[^\\s]+)$/`,
        type: 'text' as const,
        hint: 'Picture of the channel, a square image looks best',
        optional: true,
      },
      {
        key: 'apiKey',
        label: 'API key',
        validation: `/^.{3,}$/`,
        type: 'password' as const,
      },
    ];
  }

  protected parseCredentials(token: string): CustomApiCredentials {
    const body = JSON.parse(
      Buffer.from(token, 'base64').toString()
    ) as CustomApiCredentials;

    return {
      channelName: (body.channelName || '').trim(),
      postUrl: (body.postUrl || '').trim(),
      profileUrl: (body.profileUrl || '').trim(),
      logoUrl: (body.logoUrl || '').trim(),
      listUrl: (body.listUrl || '').trim(),
      apiKey: (body.apiKey || '').trim(),
    };
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh?: string;
  }) {
    let credentials: CustomApiCredentials;
    try {
      credentials = this.parseCredentials(params.code);
    } catch (err) {
      return 'Invalid credentials';
    }

    if (
      !credentials.channelName ||
      !credentials.postUrl ||
      !credentials.apiKey
    ) {
      return 'Channel name, Post URL and API key are required';
    }

    let profile: {
      id?: string;
      name?: string;
      avatarUrl?: string;
      username?: string;
    } = {};

    if (credentials.profileUrl) {
      // Direct fetch (not `this.fetch`): connecting is not a Temporal activity
      let response: Response;
      try {
        response = await fetch(credentials.profileUrl, {
          headers: {
            Authorization: `Bearer ${credentials.apiKey}`,
            Accept: 'application/json',
          },
          // @ts-ignore - undici-only option; blocks SSRF to internal IPs
          dispatcher: getSsrfSafeDispatcher(),
        });
      } catch (err) {
        console.log(err);
        return 'Could not reach the Profile URL';
      }

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        let message = '';
        try {
          message = JSON.parse(errorBody)?.message || '';
        } catch (err) {
          // not a JSON error body
        }
        if (response.status === 401 || response.status === 403) {
          return message || 'The service rejected the API key';
        }
        return (
          message ||
          `The service returned an unexpected error (HTTP ${response.status})`
        );
      }

      try {
        profile = await response.json();
      } catch (err) {
        return 'The Profile URL did not return JSON';
      }
    }

    let host = '';
    try {
      host = new URL(credentials.postUrl).host;
    } catch (err) {
      return 'Invalid Post URL';
    }

    // without a profile, the API key tells two accounts of one service apart
    const accountId = String(
      profile?.id ||
        createHash('sha256')
          .update(credentials.apiKey)
          .digest('hex')
          .slice(0, 16)
    );

    return {
      refreshToken: '',
      expiresIn: dayjs().add(100, 'years').unix() - dayjs().unix(),
      accessToken: params.code,
      id: `${host}_${accountId}`,
      name: profile?.name
        ? `${credentials.channelName} · ${profile.name}`
        : credentials.channelName,
      picture: credentials.logoUrl || profile?.avatarUrl || '',
      username: profile?.username || credentials.channelName,
    };
  }

  // The images sent with a post: their own addresses. A channel can hand the
  // service its files another way first (see GtsProvider)
  protected async postImages(
    media: MediaContent[],
    credentials: CustomApiCredentials
  ): Promise<{ url: string; alt: string }[]> {
    return media
      .filter((item) => IMAGE_PATH.test(item.path || ''))
      .map((item) => ({ url: item.path, alt: item.alt || '' }));
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<CustomApiDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const credentials = this.parseCredentials(accessToken);
    const [firstPost] = postDetails;
    const html = firstPost?.message || '';

    const response = await this.fetch(
      credentials.postUrl,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credentials.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': firstPost.id,
        },
        body: JSON.stringify({
          id: firstPost.id,
          title: firstPost?.settings?.title || undefined,
          content: stripHtmlValidation('normal', html),
          html,
          images: await this.postImages(firstPost?.media || [], credentials),
          category: firstPost?.settings?.category || undefined,
        }),
      },
      this.identifier
    );

    let result: { id?: string | number; url?: string } = {};
    try {
      result = await response.json();
    } catch (err) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'The service did not return JSON'
      );
    }

    return [
      {
        id: firstPost.id,
        status: 'completed',
        postId: String(result?.id || ''),
        releaseURL: result?.url || '',
      },
    ];
  }

  async externalPosts(
    token: string,
    from: Date,
    to: Date
  ): Promise<ExternalPost[]> {
    const credentials = this.parseCredentials(token);
    if (!credentials.listUrl) {
      return [];
    }

    // the service answers at most LIST_MAX_DAYS per request
    const ranges: { from: Date; to: Date }[] = [];
    for (
      let start = dayjs(from);
      start.isBefore(to);
      start = start.add(LIST_MAX_DAYS, 'day')
    ) {
      const end = Math.min(
        start.add(LIST_MAX_DAYS, 'day').valueOf(),
        to.getTime()
      );
      ranges.push({ from: start.toDate(), to: new Date(end) });
    }

    const pages = await Promise.all(
      ranges.map(async (range) => {
        const url = new URL(credentials.listUrl!);
        url.searchParams.set('from', range.from.toISOString());
        url.searchParams.set('to', range.to.toISOString());

        // Direct fetch (not `this.fetch`): the calendar is not a Temporal
        // activity, and a slow service must not hold it
        const response = await fetch(url.toString(), {
          headers: {
            Authorization: `Bearer ${credentials.apiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(5000),
          // @ts-ignore - undici-only option; blocks SSRF to internal IPs
          dispatcher: getSsrfSafeDispatcher(),
        });

        if (response.status === 401) {
          throw new RefreshToken(
            this.identifier,
            '{}',
            '{}',
            'The service rejected the API key'
          );
        }

        if (!response.ok) {
          throw new Error(
            `Posts list failed for ${url.host} (HTTP ${response.status})`
          );
        }

        const data = await response.json();
        return (Array.isArray(data?.posts) ? data.posts : []) as any[];
      })
    );

    // only what the calendar can place and open safely
    return pages
      .flat()
      .filter(
        (post) =>
          post?.id &&
          /^https?:\/\//i.test(String(post.url || '')) &&
          dayjs(post.publishAt).isValid()
      )
      .map((post) => ({
        id: String(post.id),
        type: String(post.type || ''),
        title: String(post.title || ''),
        url: String(post.url || ''),
        status: post.status === 'scheduled' ? 'scheduled' : 'published',
        publishAt: String(post.publishAt),
        hidden: !!post.hidden,
        hiddenReason: post.hiddenReason || null,
      }));
  }
}
