/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await, @typescript-eslint/no-floating-promises */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  ContactSection,
  EventSection,
  LocationSection,
  PartnershipBadge,
  ProductsSection,
  SitesSection,
  SubBrandsSection,
  contactHref,
  formatAirs,
} from '../ProfileSections';
import type { EnterpriseProduct, EnterpriseSubBrand } from '../types';

const palette = {
  background: '#fafafa',
  surface: '#fff',
  border: '#ddd',
  text: '#111',
  muted: '#666',
  primary: '#0f766e',
  primaryDeep: '#075440',
  fill: '#0f766e',
  mist: '#e6f4ef',
};
const t = ((key: string, params?: Record<string, unknown>): string =>
  params ? `${key}:${JSON.stringify(params)}` : key) as never;

function product(overrides: Partial<EnterpriseProduct>): EnterpriseProduct {
  return {
    id: 'p1',
    name: 'Noche',
    description: null,
    airsMin: null,
    airsMax: null,
    airsNote: null,
    ...overrides,
  };
}

function render(element: React.JSX.Element): ReactTestRenderer {
  let renderer: ReactTestRenderer | undefined;
  act(() => {
    renderer = create(element);
  });
  return renderer!;
}

function texts(renderer: ReactTestRenderer): string {
  const collect = (node: unknown): string[] => {
    if (typeof node === 'string') return [node];
    if (Array.isArray(node)) return node.flatMap(collect);
    if (node && typeof node === 'object' && 'children' in node)
      return collect((node as { children: unknown }).children);
    return [];
  };
  return collect(renderer.toJSON()).join('');
}

describe('contactHref', () => {
  it('links only safe https URLs, emails and phone numbers', () => {
    expect(contactHref('web', 'https://batisbatis.org')).toBe('https://batisbatis.org/');
    expect(contactHref('web', 'POR CONFIRMAR')).toBeNull();
    expect(contactHref('web', 'http://insecure.example')).toBeNull();
    // eslint-disable-next-line no-script-url -- asserts that script URLs are never linked
    expect(contactHref('web', 'javascript:alert(1)')).toBeNull();
    expect(contactHref('email', 'info@batisbatis.org')).toBe('mailto:info@batisbatis.org');
    expect(contactHref('email', 'POR CONFIRMAR')).toBeNull();
    expect(contactHref('phone', '+57 313 591 9685')).toBe('tel:+573135919685');
    expect(contactHref('phone', '(604) 444 3835')).toBe('tel:6044443835');
    expect(contactHref('whatsapp', '+57 300 913 0494')).toBe('https://wa.me/573009130494');
    expect(contactHref('phone', 'POR CONFIRMAR')).toBeNull();
  });
});

describe('formatAirs', () => {
  it('describes exact amounts, ranges, minimums and pending scales', () => {
    expect(formatAirs(product({ airsMin: 15, airsMax: 15 }), t)).toBe(
      'explorer.profile.airsExact:{"min":15}'
    );
    expect(formatAirs(product({ airsMin: 25, airsMax: 125, airsNote: 'según capacidad' }), t)).toBe(
      'explorer.profile.airsRange:{"min":25,"max":125} · según capacidad'
    );
    expect(formatAirs(product({ airsMin: 5, airsNote: 'por noche' }), t)).toBe(
      'explorer.profile.airsFrom:{"min":5} · por noche'
    );
    expect(formatAirs(product({ airsNote: 'POR DEFINIR' }), t)).toBe(
      'explorer.profile.airsPending'
    );
  });
});

describe('profile sections', () => {
  it('render nothing without data', () => {
    for (const element of [
      <LocationSection key='l' location={{}} palette={palette} t={t} />,
      <ContactSection key='c' contact={{}} palette={palette} t={t} openUrl={jest.fn()} />,
      <EventSection key='e' event={{}} palette={palette} t={t} />,
      <SitesSection key='s' sites={[]} palette={palette} t={t} />,
      <ProductsSection key='p' products={undefined} palette={palette} t={t} />,
      <PartnershipBadge key='b' status={undefined} palette={palette} t={t} />,
      <PartnershipBadge key='signed' status='signed' palette={palette} t={t} />,
    ]) {
      expect(render(element).toJSON()).toBeNull();
    }
  });

  it('hides placeholders, shows unlinkable values as text and opens real contact links', () => {
    const openUrl = jest.fn(async () => undefined);
    const renderer = render(
      <ContactSection
        contact={{
          web: 'POR CONFIRMAR',
          phone: ' tbd ',
          instagram: '@batis',
          email: 'info@batisbatis.org',
        }}
        palette={palette}
        t={t}
        openUrl={openUrl}
      />
    );
    expect(renderer.root.findAllByProps({ testID: 'profile-contact-web' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'profile-contact-phone' })).toHaveLength(0);
    const instagram = renderer.root.findByProps({ testID: 'profile-contact-instagram' });
    expect(instagram.props.onPress).toBeUndefined();
    act(() => {
      renderer.root.findByProps({ testID: 'profile-contact-email' }).props.onPress();
    });
    expect(openUrl).toHaveBeenCalledWith('mailto:info@batisbatis.org');
  });

  it('renders location, coverage, event, sites, products and partnership state', () => {
    const renderer = render(
      <>
        <LocationSection
          location={{ municipality: 'La Estrella', department: 'Antioquia', coverage: 'Medellín' }}
          palette={palette}
          t={t}
        />
        <EventSection
          event={{ date: 'POR CONFIRMAR', venue: { name: 'Club', municipality: 'Cajicá' } }}
          palette={palette}
          t={t}
        />
        <SitesSection
          sites={[{ name: 'Hotel Taybo Kai', address: 'Cra. 2 #5-60', rooms: 26 }]}
          palette={palette}
          t={t}
        />
        <ProductsSection
          products={[product({ name: 'Podio', description: 'Oro', airsMin: 15, airsMax: 15 })]}
          palette={palette}
          t={t}
        />
        <PartnershipBadge status='postponed' palette={palette} t={t} />
      </>
    );
    const content = texts(renderer);
    expect(content).toContain('La Estrella, Antioquia');
    expect(content).toContain('Club · Cajicá');
    expect(content).toContain('Hotel Taybo Kai');
    expect(content).toContain('explorer.profile.rooms_other:{"count":26}');
    expect(content).not.toContain('POR CONFIRMAR');
    expect(content).toContain('Podio');
    expect(content).toContain('explorer.profile.partnership.postponed');
  });

  it('leaves placeholder-only sections out of public pages', () => {
    for (const element of [
      <LocationSection
        key='l'
        location={{ address: 'POR CONFIRMAR', coverage: 'To be confirmed.' }}
        palette={palette}
        t={t}
      />,
      <ContactSection
        key='c'
        contact={{ web: 'POR CONFIRMAR', email: 'Por confirmar', phone: '' }}
        palette={palette}
        t={t}
        openUrl={jest.fn()}
      />,
      <EventSection
        key='e'
        event={{ date: 'TBD', venue: { name: 'tbd' } }}
        palette={palette}
        t={t}
      />,
    ]) {
      expect(render(element).toJSON()).toBeNull();
    }
    const renderer = render(
      <>
        <LocationSection
          location={{
            address: 'POR CONFIRMAR',
            municipality: 'Pueblorrico',
            department: 'Antioquia',
          }}
          palette={palette}
          t={t}
        />
        <SitesSection
          sites={[{ name: 'Sede', address: 'POR CONFIRMAR', rooms: 1 }]}
          palette={palette}
          t={t}
        />
      </>
    );
    const content = texts(renderer);
    expect(content).toContain('Pueblorrico, Antioquia');
    expect(content).toContain('explorer.profile.rooms_one:{"count":1}');
    expect(content).not.toContain('POR CONFIRMAR');
  });

  it('handles partial data: coverage only, date-only events, bare sites and products', () => {
    const renderer = render(
      <>
        <LocationSection location={{ coverage: 'Valle de Aburrá' }} palette={palette} t={t} />
        <EventSection event={{ date: '30 oct' }} palette={palette} t={t} />
        <EventSection event={{ venue: { name: 'Club' } }} palette={palette} t={t} />
        <SitesSection sites={[{ name: 'Sede sin datos' }]} palette={palette} t={t} />
        <ProductsSection
          products={[product({ name: 'Solo nombre', airsMax: 10 })]}
          palette={palette}
          t={t}
        />
      </>
    );
    const content = texts(renderer);
    expect(content).toContain('Valle de Aburrá');
    expect(content).toContain('30 oct');
    expect(content).toContain('Club');
    expect(content).toContain('Sede sin datos');
    // Only a maximum: shown as an exact amount.
    expect(content).toContain('explorer.profile.airsExact:{"min":10}');
  });
});

describe('SubBrandsSection', () => {
  const brand = (overrides: Partial<EnterpriseSubBrand>): EnterpriseSubBrand => ({
    id: 'beach-1',
    slug: 'hotel-taybo-beach',
    displayName: 'Hotel Taybo Beach',
    description: 'Hotel frente al mar con vista a la bahía.',
    sector: null,
    logoUrl: 'https://cdn.example/beach.png',
    bannerUrl: null,
    location: {},
    websiteUrl: null,
    publicContact: {},
    medalCount: 1,
    medals: [],
    ...overrides,
  });

  it('renders nothing without sub-brands', () => {
    for (const subBrands of [undefined, []]) {
      const renderer = render(
        <SubBrandsSection subBrands={subBrands} palette={palette} t={t} onOpen={jest.fn()} />
      );
      expect(renderer.toJSON()).toBeNull();
    }
  });

  it('shows each brand with its logo, one line of description and its medals', () => {
    const onOpen = jest.fn();
    const renderer = render(
      <SubBrandsSection
        subBrands={[
          brand({}),
          brand({
            id: 'kai-1',
            slug: 'hotel-taybo-kai',
            displayName: 'Hotel Taybo Kai',
            description: 'POR CONFIRMAR',
            logoUrl: null,
            medalCount: 3,
          }),
          brand({
            id: 'roca-1',
            slug: 'villa-roca',
            displayName: 'Villa Roca',
            logoUrl: 'https://cdn.example/roca.png',
            medalCount: 0,
          }),
        ]}
        palette={palette}
        t={t}
        onOpen={onOpen}
      />
    );
    const content = texts(renderer);
    expect(content).toContain('explorer.enterprises.detail.subBrands');
    expect(content).toContain('Hotel frente al mar con vista a la bahía.');
    // Placeholders stay off public pages.
    expect(content).not.toContain('POR CONFIRMAR');
    expect(content).toContain('explorer.enterprises.detail.subBrandMedals_one:{"count":1}');
    expect(content).toContain('explorer.enterprises.detail.subBrandMedals_other:{"count":3}');
    expect(content).not.toContain('{"count":0}');

    const beach = renderer.root.findByProps({ testID: 'profile-sub-brand-hotel-taybo-beach' });
    expect(beach.props.accessibilityRole).toBe('link');
    expect(beach.props.accessibilityLabel).toBe(
      'Hotel Taybo Beach, explorer.enterprises.detail.subBrandMedals_one:{"count":1}'
    );
    const description = beach.findAll(
      (node) => (node.type as unknown) === 'Text' && node.props.numberOfLines === 1
    );
    expect(description.length).toBeGreaterThan(0);
    const logos = renderer.root.findAll(
      (node) => (node.type as unknown) === 'Image' && node.props.source?.uri
    );
    // Hotel Taybo Kai has no logo and shows the building icon instead.
    expect(logos.map((node) => node.props.source.uri)).toEqual([
      'https://cdn.example/beach.png',
      'https://cdn.example/roca.png',
    ]);

    act(() => {
      renderer.root.findByProps({ testID: 'profile-sub-brand-villa-roca' }).props.onPress();
    });
    expect(onOpen).toHaveBeenCalledWith('villa-roca');
  });
});
