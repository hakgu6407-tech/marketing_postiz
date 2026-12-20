import {
  CustomApiCredentials,
  CustomApiProvider,
  CustomField,
} from '@gitroom/nestjs-libraries/integrations/social/custom.api.provider';

// Fork (marketing_postiz): the GTS community feed as its own channel. It is
// the Custom API channel with the GTS addresses filled in, so connecting a
// GTS member takes only the member's API token (gts_pat_...).
const GTS_API_URL = (
  process.env.GTS_API_URL || 'https://gts-production-8d68.up.railway.app'
).replace(/\/+$/, '');
const GTS_LOGO_URL =
  process.env.GTS_LOGO_URL || 'https://gts-members.com/icon.png';

export class GtsProvider extends CustomApiProvider {
  override identifier = 'gts';
  override name = 'GTS';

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
