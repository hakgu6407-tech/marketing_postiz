import {
  CustomApiCredentials,
  CustomApiProvider,
  CustomField,
  IMAGE_PATH,
} from '@gitroom/nestjs-libraries/integrations/social/custom.api.provider';
import {
  MediaContent,
  PostDetails,
  PostResponse,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { BadBody } from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { Tool } from '@gitroom/nestjs-libraries/integrations/tool.decorator';
import { getSsrfSafeDispatcher } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { GtsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/gts.dto';
import { Integration } from '@prisma/client';

// Fork (marketing_postiz): the GTS community feed as its own channel. It is
// the Custom API channel with the GTS addresses filled in, so connecting a
// GTS member takes only the member's API token (gts_pat_...).
const GTS_API_URL = (
  process.env.GTS_API_URL || 'https://gts-production-8d68.up.railway.app'
).replace(/\/+$/, '');
// a file already stored by GTS: used as it is, never uploaded again
const GTS_FILE = /^(https?:\/\/[^/]+)?\/api\/files\/[^/?#]+$/;
const IMG_SRC = /(<img\b[^>]*?\ssrc=")([^"]+)(")/gi;

const GTS_LOGO_URL =
  process.env.GTS_LOGO_URL || 'https://gts-members.com/icon.png';

export class GtsProvider extends CustomApiProvider {
  override identifier = 'gts';
  override name = 'GTS';
  // Fork (marketing_postiz): any member can connect a GTS channel; the GTS API
  // token is what grants access, unlike the generic Custom API channel
  override adminOnly = false;
  override dto = GtsDto;

  override async customFields(): Promise<CustomField[]> {
    return [
      {
        key: 'apiKey',
        label: 'GTS API token',
        validation: `/^gts_pat_.{20,}$/`,
        type: 'password',
        hint: 'Issued by a GTS admin on the member page, starts with gts_pat_',
      },
    ];
  }

  // The addresses always come from the settings above, never from what was
  // stored, so changing GTS_API_URL moves every connected GTS channel
  protected override parseCredentials(token: string): CustomApiCredentials {
    const { apiKey } = super.parseCredentials(token);
    return {
      channelName: 'GTS',
      postUrl: `${GTS_API_URL}/api/integrations/posts`,
      profileUrl: `${GTS_API_URL}/api/integrations/me`,
      // the same address read with GET lists the member's blog posts for the
      // calendar (scheduled and published)
      listUrl: `${GTS_API_URL}/api/integrations/posts`,
      // empty, so the channel picture is the member's own profile picture;
      // the GTS mark shows as the small platform badge (icons/platforms/gts.png)
      logoUrl: '',
      apiKey,
    };
  }

  // GTS answers its errors in Korean with this header
  private headers(apiKey: string) {
    return {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      'x-gts-locale': 'ko',
    };
  }

  override maxLength() {
    return 200000;
  }

  // A post made with the same key is still being created: try again
  override handleErrors(body: string, status: number) {
    let code = '';
    try {
      code = JSON.parse(body)?.code || '';
    } catch (err) {
      // not a JSON error body
    }
    if (status === 409 && code === 'IN_PROGRESS') {
      return { type: 'retry' as const, value: 'GTS is still creating it' };
    }
    return super.handleErrors(body, status);
  }

  // The member's blog categories, for the category select of a blog post.
  // Empty when the member has no approved blog.
  @Tool({ description: 'Blog categories', dataSchema: [] })
  async blogCategories(accessToken: string) {
    const { apiKey } = this.parseCredentials(accessToken);
    try {
      const response = await fetch(
        `${GTS_API_URL}/api/integrations/blog/categories`,
        {
          headers: this.headers(apiKey),
          signal: AbortSignal.timeout(5000),
          // @ts-ignore - undici-only option; blocks SSRF to internal IPs
          dispatcher: getSsrfSafeDispatcher(),
        }
      );
      if (!response.ok) {
        return [];
      }
      const { categories } = (await response.json()) as {
        categories?: {
          id: string;
          name: string;
          parentId?: string | null;
          visible?: boolean;
        }[];
      };
      const list = categories || [];
      const names = new Map(list.map((c) => [c.id, c.name]));
      return list.map((c) => ({
        id: c.id,
        name: [c.parentId ? names.get(c.parentId) : '', c.name]
          .filter(Boolean)
          .join(' › '),
        visible: c.visible !== false,
      }));
    } catch (err) {
      return [];
    }
  }

  // GTS takes no outside image addresses: every image is uploaded to GTS
  // first and the post carries the address GTS gives back. GTS deletes an
  // upload no post uses within a day, so this runs right before posting.
  private async uploadImage(
    apiKey: string,
    url: string,
    uploaded: Map<string, string>
  ): Promise<string> {
    if (GTS_FILE.test(url)) {
      return url;
    }
    const done = uploaded.get(url);
    if (done) {
      return done;
    }

    let file: Blob;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(30000),
        // @ts-ignore - undici-only option; blocks SSRF to internal IPs
        dispatcher: getSsrfSafeDispatcher(),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      file = await response.blob();
    } catch (err) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        `Could not read the image ${url}`
      );
    }

    const form = new FormData();
    form.append('file', file, url.split(/[?#]/)[0].split('/').pop() || 'image');
    const response = await this.fetch(
      `${GTS_API_URL}/api/integrations/images`,
      { method: 'POST', headers: this.headers(apiKey), body: form },
      this.identifier
    );
    const { url: gtsUrl } = (await response.json()) as { url?: string };
    if (!gtsUrl) {
      throw new BadBody(
        this.identifier,
        '{}',
        '{}',
        'GTS did not return the image address'
      );
    }
    uploaded.set(url, gtsUrl);
    return gtsUrl;
  }

  // the images of a body, uploaded to GTS and swapped for their GTS address
  private async uploadHtmlImages(
    apiKey: string,
    html: string,
    uploaded: Map<string, string>
  ) {
    for (const [, , src] of html.matchAll(IMG_SRC)) {
      if (/^https?:\/\//i.test(src)) {
        await this.uploadImage(apiKey, src, uploaded);
      }
    }
    return html.replace(
      IMG_SRC,
      (all, before, src, after) =>
        `${before}${uploaded.get(src) || src}${after}`
    );
  }

  // the images of a feed post, uploaded to GTS first
  protected override async postImages(
    media: MediaContent[],
    credentials: CustomApiCredentials
  ) {
    const uploaded = new Map<string, string>();
    const images = await super.postImages(media, credentials);
    for (const image of images) {
      image.url = await this.uploadImage(
        credentials.apiKey,
        image.url,
        uploaded
      );
    }
    return images;
  }

  // A feed post goes the Custom API way; a blog post goes to the member's blog,
  // published at once since the post is sent at its scheduled time. The first
  // image is the cover, the others are added under the text. The Korean
  // edition follows in its own request, so one request stays under the GTS
  // size limit.
  override async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<GtsDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    const [firstPost] = postDetails;
    const settings = firstPost?.settings || ({} as GtsDto);
    if (settings.type !== 'blog') {
      return super.post(id, accessToken, postDetails, integration);
    }

    const { apiKey } = this.parseCredentials(accessToken);
    const uploaded = new Map<string, string>();
    const [cover, ...images] = (firstPost.media || [])
      .filter((media) => IMAGE_PATH.test(media.path || ''))
      .map((media) => media.path);
    const html = await this.uploadHtmlImages(
      apiKey,
      (firstPost.message || '') +
        images
          .map(
            (url) => `<p><img src="${url.replace(/"/g, '&quot;')}" alt=""></p>`
          )
          .join(''),
      uploaded
    );
    const lang = settings.lang || 'en';

    const response = await this.fetch(
      `${GTS_API_URL}/api/integrations/blog-posts`,
      {
        method: 'POST',
        headers: {
          ...this.headers(apiKey),
          'Content-Type': 'application/json',
          'Idempotency-Key': firstPost.id,
        },
        body: JSON.stringify({
          title: settings.title,
          summary: settings.summary || undefined,
          html,
          cover: cover
            ? await this.uploadImage(apiKey, cover, uploaded)
            : undefined,
          categoryId: settings.categoryId || undefined,
          lang,
        }),
      },
      this.identifier
    );

    let result: { id?: string; url?: string } = {};
    try {
      result = await response.json();
    } catch (err) {
      throw new BadBody(this.identifier, '{}', '{}', 'GTS did not return JSON');
    }

    // posting again with the same key returns the same post, so a failure
    // here is fixed by retrying the whole post
    if (result.id && lang !== 'ko' && settings.koTitle && settings.koHtml) {
      try {
        await this.fetch(
          `${GTS_API_URL}/api/integrations/blog-posts/${encodeURIComponent(
            result.id
          )}/translations/ko`,
          {
            method: 'PUT',
            headers: {
              ...this.headers(apiKey),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: settings.koTitle,
              summary: settings.koSummary || undefined,
              html: await this.uploadHtmlImages(
                apiKey,
                settings.koHtml,
                uploaded
              ),
            }),
          },
          this.identifier
        );
      } catch (err) {
        if (!(err instanceof BadBody)) {
          throw err;
        }
        throw new BadBody(
          this.identifier,
          '{}',
          '{}',
          `The post is on GTS, but its Korean edition failed: ${err.message}`
        );
      }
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

  // a member without a profile picture still gets the GTS logo
  override async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh?: string;
  }) {
    const result = await super.authenticate(params);
    if (typeof result === 'string' || result.picture) return result;
    return { ...result, picture: GTS_LOGO_URL };
  }
}
