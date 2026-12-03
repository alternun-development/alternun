/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import React from 'react';
import { Linking, Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  canvaEmbedUrl,
  MarketplaceProjectDetailView,
  MarketplaceProjectRequestError,
  projectAllies,
} from '../../components/marketplace/MarketplaceProjectDetail';
import type { MarketplacePublicProject } from '../../components/marketplace/types';

jest.mock('../../components/onboarding/AirsIntroVideoCard', () => ({
  __esModule: true,
  default: 'MockVideoCard',
}));

jest.mock('../../components/marketplace/MarketplaceProjectComments', () => ({
  __esModule: true,
  default: () => null,
}));

// The medals to earn load on their own and have their own tests.
jest.mock('../../components/honorAwards/HonorAwardCatalogSection', () => ({
  __esModule: true,
  default: () => null,
}));

const palette = {
  background: '#fff',
  surface: '#fff',
  border: '#ddd',
  text: '#111',
  muted: '#666',
  primary: '#087f63',
  primaryDeep: '#075440',
  fill: '#0f766e',
  mist: '#eee',
};
const t = ((key: string): string => key) as never;
const project: MarketplacePublicProject = {
  id: 'project-1',
  slug: 'forest-hotel',
  status: 'published',
  categoryCode: 'hospitality_ecotourism',
  locale: 'es',
  availableLocales: ['es', 'en'],
  title: 'Hotel del bosque',
  location: 'Colombia',
  theme: 'Naturaleza',
  description: 'Descanso que protege.',
  waysToContribute: ['Visitar'],
  enterprise: { slug: 'bosque-vivo', displayName: 'Bosque Vivo' },
  media: [
    {
      id: 'logo',
      kind: 'logo',
      url: 'https://cdn.example/logo.png',
      embedUrl: null,
      altText: { es: 'Logo' },
      caption: {},
      sortOrder: 0,
      isActive: true,
    },
    {
      id: 'cover',
      kind: 'cover',
      url: 'https://cdn.example/cover.png',
      embedUrl: null,
      altText: { es: 'Bosque' },
      caption: {},
      sortOrder: 0,
      isActive: true,
    },
    {
      id: 'gallery',
      kind: 'gallery_image',
      url: 'https://cdn.example/gallery.png',
      embedUrl: null,
      altText: { es: 'Sendero' },
      caption: {},
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'video',
      kind: 'video',
      url: 'https://cdn.example/video.mp4?signature=example',
      embedUrl: null,
      altText: {},
      caption: {},
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'canva',
      kind: 'canva',
      url: 'https://www.canva.com/design/example',
      embedUrl: null,
      altText: {},
      caption: {},
      sortOrder: 3,
      isActive: true,
    },
  ],
};

async function render(
  loader: React.ComponentProps<typeof MarketplaceProjectDetailView>['loader']
): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <MarketplaceProjectDetailView
        slug='forest-hotel'
        locale='es'
        palette={palette}
        t={t}
        loader={loader}
        onBack={() => undefined}
      />
    );
    await Promise.resolve();
  });
  return renderer!;
}

describe('Marketplace project detail', () => {
  it('uses the video player for a direct video file', async () => {
    const renderer = await render(() => Promise.resolve(project));
    expect(renderer.root.findByProps({ testID: 'project-detail-cover' })).toBeTruthy();
    expect(renderer.root.findByProps({ testID: 'project-detail-logo' })).toBeTruthy();
    expect(renderer.root.findByProps({ testID: 'project-detail-gallery' })).toBeTruthy();
    // The project gallery is the same slider as the enterprise page (photos, arrows, dots).
    const gallery = renderer.root.findByProps({ testID: 'project-detail-gallery' });
    expect(gallery.findAllByProps({ testID: 'gallery-slider' }).length).toBeGreaterThan(0);
    expect(renderer.root.findByProps({ testID: 'project-detail-video' })).toBeTruthy();
    expect(renderer.root.findAllByType('MockVideoCard' as never)).toHaveLength(1);
    expect(renderer.root.findAllByProps({ testID: 'project-detail-video-external' })).toHaveLength(
      0
    );
    expect(renderer.root.findByProps({ testID: 'project-detail-canva' })).toBeTruthy();
  });

  it('lists the enterprises that back the project and opens each one', async () => {
    const onOpenEnterprise = jest.fn();
    const withAllies = {
      ...project,
      allies: projectAllies([
        {
          slug: 'hoteles-taybo',
          displayName: 'Hoteles Taybo',
          sector: 'Hotelería',
          logoUrl: 'https://cdn.example/taybo.png',
          relation: 'sponsor',
        },
      ]),
    };
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <MarketplaceProjectDetailView
          slug='forest-hotel'
          locale='es'
          palette={palette}
          t={t}
          loader={() => Promise.resolve(withAllies)}
          onBack={() => undefined}
          onOpenEnterprise={onOpenEnterprise}
        />
      );
      await Promise.resolve();
    });
    expect(
      renderer!.root.findAllByProps({ testID: 'project-detail-allies' }).length
    ).toBeGreaterThan(0);
    const card = renderer!.root.findAll(
      (node) => node.props.testID === 'project-detail-ally-hoteles-taybo' && !!node.props.onPress
    )[0];
    void act(() => card.props.onPress());
    expect(onOpenEnterprise).toHaveBeenCalledWith('hoteles-taybo');
  });

  it('hides the allies section without allies and drops malformed or unsafe entries', async () => {
    const renderer = await render(() => Promise.resolve({ ...project, allies: [] }));
    expect(renderer.root.findAllByProps({ testID: 'project-detail-allies' })).toHaveLength(0);
    expect(
      projectAllies([
        { slug: 'ok', displayName: 'Ok', logoUrl: 'http://insecure.example/logo.png' },
        { slug: 42, displayName: 'Bad' },
        null,
        'nope',
      ])
    ).toEqual([
      { slug: 'ok', displayName: 'Ok', sector: null, logoUrl: null, relation: 'partner' },
    ]);
    expect(projectAllies(undefined)).toEqual([]);
  });

  it('opens the enterprise detail from the project', async () => {
    const onOpenEnterprise = jest.fn();
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <MarketplaceProjectDetailView
          slug='forest-hotel'
          locale='es'
          palette={palette}
          t={t}
          loader={() => Promise.resolve(project)}
          onBack={() => undefined}
          onOpenEnterprise={onOpenEnterprise}
        />
      );
      await Promise.resolve();
    });
    void act(() =>
      renderer!.root.findByProps({ testID: 'project-detail-enterprise' }).props.onPress()
    );
    expect(onOpenEnterprise).toHaveBeenCalledWith('bosque-vivo');
  });

  it('hides the owner link when the owner has no public page', async () => {
    const renderer = await render(() =>
      Promise.resolve({ ...project, enterprise: { ...project.enterprise, listed: false } })
    );
    expect(renderer.root.findAllByProps({ testID: 'project-detail-enterprise' })).toHaveLength(0);
  });

  it('shows the project admin link only to people who can manage the project', async () => {
    const plain = await render(() => Promise.resolve(project));
    expect(plain.root.findAllByProps({ testID: 'project-detail-admin' })).toHaveLength(0);

    const openUrl = jest.fn(() => Promise.resolve());
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <MarketplaceProjectDetailView
          slug='forest-hotel'
          locale='es'
          palette={palette}
          t={t}
          loader={() => Promise.resolve(project)}
          onBack={() => undefined}
          openUrl={openUrl}
          adminUrl='https://testnet.admin.alternun.co'
          adminAccess={{
            isGlobalAdmin: false,
            canOpenAdminPanel: true,
            roles: ['partner_operator'],
            scopes: [
              {
                role: 'partner_operator',
                enterpriseId: 'other',
                enterpriseSlug: null,
                projectId: project.id,
                projectSlug: null,
              },
            ],
          }}
        />
      );
      await Promise.resolve();
    });
    const [button] = renderer!.root.findAllByProps({ testID: 'project-detail-admin' });
    expect(button.props.url).toBe(
      `https://testnet.admin.alternun.co/marketplace/projects/${project.id}`
    );
  });

  it('opens the in-app manage view instead of the admin console', async () => {
    const openUrl = jest.fn(() => Promise.resolve());
    const onManageProject = jest.fn();
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <MarketplaceProjectDetailView
          slug='forest-hotel'
          locale='es'
          palette={palette}
          t={t}
          loader={() => Promise.resolve(project)}
          onBack={() => undefined}
          openUrl={openUrl}
          onManageProject={onManageProject}
          adminAccess={{ isGlobalAdmin: true, canOpenAdminPanel: true, roles: [], scopes: [] }}
        />
      );
      await Promise.resolve();
    });
    const [button] = renderer!.root.findAllByProps({ testID: 'project-detail-admin' });
    await act(async () => {
      await button.props.openUrl(button.props.url);
    });
    expect(onManageProject).toHaveBeenCalledWith(project.id);
    expect(openUrl).not.toHaveBeenCalled();
  });

  it('opens a non-file video in the system browser', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const externalVideo = project.media.map((item) =>
      item.kind === 'video'
        ? {
            ...item,
            url: 'https://www.youtube.com/watch?v=example',
            embedUrl: 'https://www.youtube.com/embed/example',
          }
        : item
    );
    const renderer = await render(() => Promise.resolve({ ...project, media: externalVideo }));
    expect(renderer.root.findAllByType('MockVideoCard' as never)).toHaveLength(0);
    await act(async () => {
      renderer.root.findByProps({ testID: 'project-detail-video-external' }).props.onPress();
      await Promise.resolve();
    });
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(Linking.openURL).toHaveBeenCalledWith('https://www.youtube.com/watch?v=example');
    jest.restoreAllMocks();
  });
  it('lists ways to take part as plain text and hides placeholder contact and location', async () => {
    const renderer = await render(() =>
      Promise.resolve({
        ...project,
        waysToContribute: ['Conoce el proyecto', 'Suma Airs con los aliados del proyecto'],
        locationDetails: { address: 'POR CONFIRMAR', municipality: 'Pueblorrico' },
        publicContact: { web: 'POR CONFIRMAR', email: 'por confirmar', phone: 'TBD' },
      })
    );
    const ways = renderer.root.findByProps({ testID: 'project-detail-ways' });
    // Nothing in the list is pressable, so nothing looks like a button.
    expect(ways.findAll((node) => typeof node.props.onPress === 'function')).toHaveLength(0);
    const content = JSON.stringify(renderer.toJSON());
    expect(content).toContain('Suma Airs con los aliados del proyecto');
    expect(content).toContain('Pueblorrico');
    expect(content).not.toMatch(/por confirmar/i);
    expect(renderer.root.findAllByProps({ testID: 'profile-contact' })).toHaveLength(0);
  });

  it('omits media sections when none are available', async () => {
    const renderer = await render(() => Promise.resolve({ ...project, media: [] }));
    expect(renderer.root.findAllByProps({ testID: 'project-detail-gallery' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'project-detail-video' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'project-detail-canva' })).toHaveLength(0);
  });

  it('keeps the way back at the top while the page scrolls', async () => {
    const renderer = await render(() => Promise.resolve({ ...project, media: [] }));
    const scroll = renderer.root.findAll(
      (n) => n.props.testID === 'project-detail' && n.props.stickyHeaderIndices !== undefined
    )[0];
    expect(scroll.props.stickyHeaderIndices).toEqual([0]);
    const first = React.Children.toArray(
      scroll.props.children as React.ReactNode
    )[0] as React.ReactElement<{
      testID?: string;
    }>;
    expect(first.props.testID).toBe('project-detail-back-bar');
    const bar = renderer.root.findAll((n) => n.props.testID === 'project-detail-back-bar')[0];
    expect(bar.findAll((n) => n.props.children === 'explorer.detail.back').length).toBeGreaterThan(
      0
    );
  });

  it('shows the unavailable state for a 404', async () => {
    const renderer = await render(() => Promise.reject(new MarketplaceProjectRequestError(404)));
    expect(renderer.root.findByProps({ testID: 'project-detail-not-found' })).toBeTruthy();
  });

  it('retries a failed request', async () => {
    let calls = 0;
    const renderer = await render(() => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(project);
    });
    expect(renderer.root.findByProps({ testID: 'project-detail-error' })).toBeTruthy();
    await act(async () => {
      renderer.root.findByProps({ testID: 'project-detail-retry' }).props.onPress();
      await Promise.resolve();
    });
    expect(calls).toBe(2);
    expect(renderer.root.findByProps({ testID: 'project-detail-cover' })).toBeTruthy();
  });

  it('ignores non-https media URLs', async () => {
    const insecure = project.media.map((item) => ({
      ...item,
      url: item.kind === 'video' ? 'http://cdn.example/video.mp4' : item.url,
    }));
    const renderer = await render(() => Promise.resolve({ ...project, media: insecure }));
    expect(renderer.root.findAllByProps({ testID: 'project-detail-video' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'project-detail-video-external' })).toHaveLength(
      0
    );
  });
});

describe('Marketplace project detail Canva presentation', () => {
  const originalOs = Platform.OS;
  const embedUrl = 'https://www.canva.com/design/example/view?embed';

  function setPlatform(os: string): void {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  }

  function withCanva(url: string, embed: string | null = null): MarketplacePublicProject {
    return {
      ...project,
      media: project.media.map((item) =>
        item.kind === 'canva' ? { ...item, url, embedUrl: embed } : item
      ),
    };
  }

  afterEach(() => setPlatform(originalOs));

  it('embeds an allowed Canva link on web in a sandboxed, lazy iframe', async () => {
    setPlatform('web');
    const renderer = await render(() =>
      Promise.resolve(withCanva('https://www.canva.com/design/example/view', embedUrl))
    );

    const frame = renderer.root.findByType('iframe' as never);
    expect(frame.props.src).toBe(embedUrl);
    expect(frame.props.title).toBe('explorer.detail.presentationTitle');
    expect(frame.props.loading).toBe('lazy');
    expect(frame.props.sandbox).toBe(
      'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'
    );
    expect(frame.props.sandbox).not.toMatch(/allow-top-navigation|allow-forms|allow-modals/);
    expect(renderer.root.findByProps({ testID: 'project-detail-canva-embed' })).toBeTruthy();
    expect(renderer.root.findAllByProps({ testID: 'project-detail-canva' })).toHaveLength(0);
  });

  it('falls back to the button on web when the host is not allowed', async () => {
    setPlatform('web');
    const renderer = await render(() =>
      Promise.resolve(withCanva('https://canva.example.com/design/example/view?embed'))
    );

    expect(renderer.root.findAllByType('iframe' as never)).toHaveLength(0);
    expect(renderer.root.findByProps({ testID: 'project-detail-canva' })).toBeTruthy();
  });

  it('falls back to the button on web when the link is not an embed link', async () => {
    setPlatform('web');
    const renderer = await render(() => Promise.resolve(project));

    expect(renderer.root.findAllByType('iframe' as never)).toHaveLength(0);
    expect(renderer.root.findByProps({ testID: 'project-detail-canva' })).toBeTruthy();
  });

  it('renders neither embed nor button on web without Canva media', async () => {
    setPlatform('web');
    const renderer = await render(() =>
      Promise.resolve({
        ...project,
        media: project.media.filter((item) => item.kind !== 'canva'),
      })
    );

    expect(renderer.root.findAllByType('iframe' as never)).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'project-detail-canva' })).toHaveLength(0);
  });

  it('keeps the button on native even for an allowed embed link', async () => {
    setPlatform('ios');
    const renderer = await render(() =>
      Promise.resolve(withCanva('https://www.canva.com/design/example/view', embedUrl))
    );

    expect(renderer.root.findAllByType('iframe' as never)).toHaveLength(0);
    expect(renderer.root.findByProps({ testID: 'project-detail-canva' })).toBeTruthy();
  });

  it('accepts only HTTPS embed links on the allowed Canva hosts', () => {
    const media = project.media.find((item) => item.kind === 'canva')!;
    const check = (url: string, embed: string | null = null): string | null =>
      canvaEmbedUrl({ ...media, url, embedUrl: embed });

    expect(check('https://canva.com/design/x/view?embed')).toBe(
      'https://canva.com/design/x/view?embed'
    );
    expect(check('https://www.canva.com/design/x/view', embedUrl)).toBe(embedUrl);
    expect(check('http://www.canva.com/design/x/view?embed')).toBeNull();
    expect(check('https://www.canva.com.evil.example/design/x/view?embed')).toBeNull();
    expect(check('https://user:pass@www.canva.com/design/x/view?embed')).toBeNull();
    expect(check('https://www.canva.com:8443/design/x/view?embed')).toBeNull();
    expect(check('ftp://www.canva.com/design/x/view?embed')).toBeNull();
    expect(canvaEmbedUrl(undefined)).toBeNull();
  });
});
