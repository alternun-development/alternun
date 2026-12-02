import React from 'react';
import { act, create } from 'react-test-renderer';
import ProgressiveImage from '../../components/common/ProgressiveImage';
import { loadMarketplaceProjects, MarketplaceProjectBrowser } from '../explore';

jest.mock('@alternun/ui', () => ({
  useTheme: () => ({
    theme: new Proxy({}, { get: (_target, key) => (key === 'isDark' ? false : '#000') }),
  }),
  darkTheme: { cardBg: '#000', cardBorder: '#000' },
  lightTheme: { cardBg: '#fff', cardBorder: '#fff' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('../../components/i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../components/settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ themeMode: 'light', language: 'en' }),
}));
jest.mock('../../components/auth/AppAuthProvider', () => ({
  useAuth: () => ({ user: null, client: { getSessionToken: () => Promise.resolve(null) } }),
}));
jest.mock('../../components/common/ScreenShell', () => ({
  __esModule: true,
  default: ({ children }) => children,
}));
jest.mock('../../hooks/useAirsReviewAccess', () => ({ useAirsReviewAccess: () => false }));
jest.mock('../../components/marketplace/MarketplaceEnterpriseDirectory', () => ({
  MarketplaceEnterpriseBrowser: 'MockEnterpriseBrowser',
}));

const COVER_HASH = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';
const LOGO_HASH = 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH';

const published = {
  id: 'project-1',
  slug: 'forest-stay',
  status: 'published',
  categoryCode: 'conservation',
  title: 'Forest stay',
  location: 'Colombia',
  theme: 'Conservation',
  description: 'A regenerative stay.',
  waysToContribute: ['Visit'],
  media: [
    { kind: 'cover', url: 'https://cdn.example/cover.jpg', isActive: true, blurhash: COVER_HASH },
    { kind: 'logo', url: 'https://cdn.example/logo.png', isActive: true, blurhash: LOGO_HASH },
  ],
};

const palette = {
  background: '#fff',
  surface: '#fff',
  surfaceStrong: '#fff',
  border: '#ddd',
  text: '#111',
  muted: '#666',
  primary: '#087f63',
  primaryDeep: '#075440',
  fill: '#0f766e',
  mist: '#eee',
  hero: '#eee',
};

function respond(projects) {
  return jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ data: projects }),
  });
}

describe('Explorer images load with their blurred preview', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps the blurhash of the card image and the logo, and leaves it out when absent', async () => {
    respond([
      published,
      {
        ...published,
        id: 'project-2',
        slug: 'plain',
        media: [{ kind: 'gallery_image', url: 'https://cdn.example/g.jpg', isActive: true }],
      },
    ]);
    const [withHash, plain] = await loadMarketplaceProjects('en');
    expect(withHash).toMatchObject({
      imageUrl: 'https://cdn.example/cover.jpg',
      imageBlurhash: COVER_HASH,
      logoUrl: 'https://cdn.example/logo.png',
      logoBlurhash: LOGO_HASH,
    });
    expect(plain.imageUrl).toBe('https://cdn.example/g.jpg');
    expect('imageBlurhash' in plain).toBe(false);
    expect('logoBlurhash' in plain).toBe(false);
  });

  it('renders project card images and logos with their blurhash', async () => {
    respond([published]);
    const [project] = await loadMarketplaceProjects('en');
    let renderer;
    await act(async () => {
      renderer = create(
        <MarketplaceProjectBrowser
          locale='es'
          palette={palette}
          t={(key) => key}
          loader={() => Promise.resolve([project])}
          onOpenProject={() => undefined}
        />
      );
      await Promise.resolve();
    });
    const images = renderer.root
      .findAllByType(ProgressiveImage)
      .map((node) => [node.props.source.uri, node.props.blurhash]);
    expect(images).toEqual(
      expect.arrayContaining([
        ['https://cdn.example/cover.jpg', COVER_HASH],
        ['https://cdn.example/logo.png', LOGO_HASH],
      ])
    );
    act(() => renderer.unmount());
  });
});
