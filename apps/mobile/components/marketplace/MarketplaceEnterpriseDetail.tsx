import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  ExternalLink,
  MapPin,
  RotateCcw,
} from 'lucide-react-native';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ProgressiveImage from '../common/ProgressiveImage';
import { resolveMobileApiBaseUrl } from '../../utils/runtimeConfig';
import { isPublicProject } from './MarketplaceProjectDetail';
import { isMarketplaceEnterprise, safeEnterpriseUrl } from './MarketplaceEnterpriseDirectory';
import {
  ContactSection,
  EventSection,
  LocationSection,
  PartnershipBadge,
  ProductsSection,
  SitesSection,
  SubBrandsSection,
} from './ProfileSections';
import { AdminEntryButton } from './AdminEntryButton';
import { enterprisePlace } from './publicDisplay';
import {
  adminEnterpriseUrl,
  canManageEnterprise,
  type ResolvedAdminAccess,
} from '../../utils/adminAccess';
import type {
  DetailPalette,
  EnterpriseSubBrand,
  MarketplaceEnterpriseDetail,
  ParentEnterprise,
  Translate,
} from './types';
import HonorAwardsSection from '../honorAwards/HonorAwardsSection';
import HonorAwardCatalogSection from '../honorAwards/HonorAwardCatalogSection';
import { GallerySlider } from './GallerySlider';

export class MarketplaceEnterpriseRequestError extends Error {
  constructor(readonly status: number) {
    super(`Marketplace enterprise request failed with ${status}.`);
  }
}

function isMarketplaceEnterpriseDetail(value: unknown): value is MarketplaceEnterpriseDetail {
  if (!isMarketplaceEnterprise(value)) return false;
  const detail = value as Partial<MarketplaceEnterpriseDetail>;
  return Array.isArray(detail.projects) && detail.projects.every(isPublicProject);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The sub-brands of a response: well-formed ones only, with safe https links. */
export function parseSubBrands(value: unknown): EnterpriseSubBrand[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.slug !== 'string' ||
      typeof item.displayName !== 'string'
    )
      return [];
    const brand = item as Partial<EnterpriseSubBrand>;
    const medals = Array.isArray(brand.medals)
      ? brand.medals.filter((medal: unknown) => isRecord(medal) && typeof medal.id === 'string')
      : [];
    return [
      {
        id: item.id,
        slug: item.slug,
        displayName: item.displayName,
        description: typeof brand.description === 'string' ? brand.description : null,
        sector: typeof brand.sector === 'string' ? brand.sector : null,
        logoUrl: safeEnterpriseUrl(brand.logoUrl),
        bannerUrl: safeEnterpriseUrl(brand.bannerUrl),
        location: isRecord(brand.location) ? brand.location : {},
        websiteUrl: safeEnterpriseUrl(brand.websiteUrl),
        publicContact: isRecord(brand.publicContact) ? brand.publicContact : {},
        medalCount:
          Number.isInteger(brand.medalCount) && Number(brand.medalCount) >= 0
            ? Number(brand.medalCount)
            : medals.length,
        medals,
      },
    ];
  });
}

/** The main enterprise of a sub-brand, or null when the response names none. */
export function parseParentEnterprise(value: unknown): ParentEnterprise | null {
  if (!isRecord(value) || typeof value.slug !== 'string' || typeof value.displayName !== 'string')
    return null;
  return {
    slug: value.slug,
    displayName: value.displayName,
    logoUrl: safeEnterpriseUrl(typeof value.logoUrl === 'string' ? value.logoUrl : null),
  };
}

export async function loadMarketplaceEnterprise(
  slug: string,
  locale: string,
  signal?: AbortSignal
): Promise<MarketplaceEnterpriseDetail> {
  const response = await fetch(
    `${resolveMobileApiBaseUrl()}/v1/enterprises/${encodeURIComponent(
      slug
    )}?locale=${encodeURIComponent(locale)}`,
    { signal }
  );
  if (!response.ok) throw new MarketplaceEnterpriseRequestError(response.status);
  const payload: unknown = await response.json();
  if (!isMarketplaceEnterpriseDetail(payload)) throw new MarketplaceEnterpriseRequestError(502);
  return {
    ...payload,
    logo:
      payload.logo && safeEnterpriseUrl(payload.logo.url)
        ? { ...payload.logo, url: safeEnterpriseUrl(payload.logo.url)! }
        : null,
    websiteUrl: safeEnterpriseUrl(payload.websiteUrl),
    bannerUrl: safeEnterpriseUrl(payload.bannerUrl),
    // Only safe https photos; older API responses have no gallery.
    gallery: (payload.gallery ?? []).flatMap((image) => {
      const url = safeEnterpriseUrl(image.url);
      return url ? [{ url, altText: image.altText, blurhash: image.blurhash }] : [];
    }),
    // Older API responses have neither.
    subBrands: parseSubBrands(payload.subBrands),
    parentEnterprise: parseParentEnterprise(payload.parentEnterprise),
  };
}

export function MarketplaceEnterpriseDetailView({
  slug,
  locale,
  palette,
  t,
  loader = loadMarketplaceEnterprise,
  onBack,
  onOpenProject,
  onOpenEnterprise,
  openUrl = async (url) => Linking.openURL(url),
  adminUrl = null,
  adminAccess = null,
  onManageEnterprise,
  reduceMotion = false,
}: {
  slug: string;
  locale: string;
  palette: DetailPalette;
  t: Translate;
  loader?: typeof loadMarketplaceEnterprise;
  onBack: () => void;
  onOpenProject: (slug: string) => void;
  /** Opens another enterprise page: a sub-brand, or the main enterprise of a sub-brand. */
  onOpenEnterprise?: (slug: string) => void;
  openUrl?: (url: string) => Promise<unknown>;
  /** Admin panel origin when the viewer holds an admin role; null hides the entry point. */
  adminUrl?: string | null;
  /** The viewer's admin roles; the link shows only for enterprises they can manage. */
  adminAccess?: ResolvedAdminAccess | null;
  /** Opens the in-app manage view; without it the link opens the admin console. */
  onManageEnterprise?: (enterpriseId: string) => void;
  /** The person turned animations off: the gallery slides without zooming the photo in focus. */
  reduceMotion?: boolean;
}): React.JSX.Element {
  const [enterprise, setEnterprise] = useState<MarketplaceEnterpriseDetail | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setEnterprise(null);
    setState('loading');
    void loader(slug, locale, controller.signal)
      .then((item) => {
        if (controller.signal.aborted) return;
        setEnterprise(item);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof MarketplaceEnterpriseRequestError && error.status === 404
            ? 'not-found'
            : 'error'
        );
      });
    return () => controller.abort();
  }, [loader, locale, requestVersion, slug]);
  const place = enterprise ? enterprisePlace(enterprise, locale) : null;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      testID='enterprise-detail'
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      // The way back stays at the top while the page scrolls.
      stickyHeaderIndices={[0]}
    >
      <View
        testID='enterprise-detail-back-bar'
        style={[styles.backBar, { backgroundColor: palette.background }]}
      >
        <Pressable accessibilityRole='button' onPress={onBack} style={styles.backButton}>
          <ArrowLeft size={18} color={palette.primaryDeep} />
          <Text style={[styles.backText, { color: palette.primaryDeep }]}>
            {t('explorer.enterprises.detail.back')}
          </Text>
        </Pressable>
      </View>

      {state === 'loading' ? (
        <View
          testID='enterprise-detail-loading'
          style={[styles.state, { borderColor: palette.border }]}
        >
          <Text style={{ color: palette.muted }}>{t('explorer.enterprises.detail.loading')}</Text>
        </View>
      ) : null}
      {state === 'not-found' ? (
        <View
          testID='enterprise-detail-not-found'
          style={[styles.state, { borderColor: palette.border }]}
        >
          <Building2 size={30} color={palette.primary} />
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            {t('explorer.enterprises.detail.unavailable')}
          </Text>
        </View>
      ) : null}
      {state === 'error' ? (
        <View
          testID='enterprise-detail-error'
          style={[styles.state, { borderColor: palette.border }]}
        >
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            {t('explorer.enterprises.detail.error')}
          </Text>
          <Pressable
            testID='enterprise-detail-retry'
            accessibilityRole='button'
            onPress={() => setRequestVersion((value) => value + 1)}
            style={[styles.primaryButton, { backgroundColor: palette.fill }]}
          >
            <RotateCcw size={16} color='#effff7' />
            <Text style={styles.primaryButtonText}>{t('explorer.enterprises.retry')}</Text>
          </Pressable>
        </View>
      ) : null}
      {state === 'ready' && enterprise ? (
        <>
          <View
            style={[styles.hero, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            {(onManageEnterprise !== undefined || adminUrl !== null) &&
            canManageEnterprise(adminAccess, enterprise.id) ? (
              <AdminEntryButton
                testID='enterprise-detail-admin'
                label={t('explorer.admin.manageEnterprise')}
                url={
                  onManageEnterprise
                    ? `/manage/enterprise/${enterprise.id}`
                    : adminEnterpriseUrl(enterprise.id, adminUrl!)
                }
                color={palette.primaryDeep}
                borderColor={palette.border}
                floating
                backgroundColor={palette.surface}
                openUrl={
                  onManageEnterprise
                    ? () => Promise.resolve(onManageEnterprise(enterprise.id))
                    : openUrl
                }
              />
            ) : null}
            {enterprise.bannerUrl ? (
              <ProgressiveImage
                testID='enterprise-detail-banner'
                source={{ uri: enterprise.bannerUrl }}
                blurhash={enterprise.bannerBlurhash}
                accessibilityLabel={enterprise.displayName}
                style={styles.banner}
                contentFit='cover'
              />
            ) : null}
            {enterprise.logo ? (
              <ProgressiveImage
                testID='enterprise-detail-logo'
                source={{ uri: enterprise.logo.url }}
                blurhash={enterprise.logo.blurhash}
                accessibilityLabel={enterprise.logo.altText || enterprise.displayName}
                style={styles.logo}
                contentFit='contain'
              />
            ) : (
              <View style={[styles.logoFallback, { backgroundColor: palette.mist }]}>
                <Building2 size={34} color={palette.primary} />
              </View>
            )}
            {enterprise.parentEnterprise && onOpenEnterprise ? (
              <Pressable
                testID='enterprise-detail-parent'
                accessibilityRole='link'
                onPress={() => onOpenEnterprise(enterprise.parentEnterprise!.slug)}
                hitSlop={8}
                style={styles.parentLink}
              >
                <Text style={[styles.parentText, { color: palette.primaryDeep }]}>
                  {t('explorer.enterprises.detail.partOf', {
                    name: enterprise.parentEnterprise.displayName,
                  })}
                </Text>
                <ChevronRight size={15} color={palette.primaryDeep} />
              </Pressable>
            ) : null}
            {/* The website link sits next to the name and wraps below it on narrow screens. */}
            <View testID='enterprise-detail-title-row' style={styles.titleRow}>
              <Text style={[styles.title, { color: palette.text }]}>{enterprise.displayName}</Text>
              {enterprise.websiteUrl ? (
                <Pressable
                  testID='enterprise-detail-website'
                  accessibilityRole='link'
                  accessibilityLabel={t('explorer.enterprises.detail.website')}
                  onPress={() => void openUrl(enterprise.websiteUrl!)}
                  hitSlop={8}
                  style={[styles.websiteLink, { borderColor: palette.border }]}
                >
                  <ExternalLink size={14} color={palette.primaryDeep} />
                  <Text style={[styles.websiteText, { color: palette.primaryDeep }]}>
                    {t('explorer.enterprises.detail.website')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {enterprise.sector ? (
              <Text testID='enterprise-detail-sector' style={{ color: palette.muted }}>
                {enterprise.sector}
              </Text>
            ) : null}
            <PartnershipBadge status={enterprise.partnershipStatus} palette={palette} t={t} />
            {place ? (
              <View testID='enterprise-detail-place' style={styles.metaRow}>
                <MapPin size={16} color={palette.muted} />
                <Text style={{ color: palette.muted }}>{place}</Text>
              </View>
            ) : null}
          </View>

          {enterprise.description ? (
            <View
              testID='enterprise-detail-about'
              style={[
                styles.about,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.profile.about')}
              </Text>
              <Text style={[styles.description, { color: palette.text }]}>
                {enterprise.description}
              </Text>
            </View>
          ) : null}
          {enterprise.gallery?.length ? (
            <View testID='enterprise-detail-gallery' style={styles.gallery}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.detail.gallery')}
              </Text>
              <GallerySlider
                images={enterprise.gallery}
                fallbackAlt={enterprise.displayName}
                colors={{ accent: palette.primaryDeep, muted: palette.border }}
                animated={!reduceMotion}
                labels={{
                  previous: t('explorer.detail.galleryPrevious'),
                  next: t('explorer.detail.galleryNext'),
                  photo: (index, total) =>
                    t('explorer.detail.galleryPhoto', {
                      index: String(index),
                      total: String(total),
                    }),
                  pause: t('explorer.detail.galleryPause'),
                  play: t('explorer.detail.galleryPlay'),
                }}
              />
            </View>
          ) : null}
          {onOpenEnterprise ? (
            <SubBrandsSection
              subBrands={enterprise.subBrands}
              palette={palette}
              t={t}
              onOpen={onOpenEnterprise}
            />
          ) : null}
          <ProductsSection products={enterprise.products} palette={palette} t={t} />
          <HonorAwardCatalogSection
            source={{ kind: 'enterprise', slug: enterprise.slug }}
            c={{
              text: palette.text,
              muted: palette.muted,
              border: palette.border,
              accent: palette.primaryDeep,
            }}
          />
          <EventSection event={enterprise.eventDetails} palette={palette} t={t} />
          <LocationSection location={enterprise.location} palette={palette} t={t} />
          <SitesSection sites={enterprise.sites} palette={palette} t={t} />
          <ContactSection
            contact={enterprise.publicContact}
            palette={palette}
            t={t}
            openUrl={openUrl}
          />
          <HonorAwardsSection
            scope={{ kind: 'enterprise-public', slug: enterprise.slug }}
            c={{
              text: palette.text,
              muted: palette.muted,
              border: palette.border,
              accent: palette.primaryDeep,
            }}
            subtitle={t('profile.honorAwards.enterpriseSubtitle')}
            hideWhenEmpty
          />

          {/* A sub-brand may have no projects of its own. */}
          {enterprise.projects.length > 0 ? (
            <View testID='enterprise-detail-projects' style={styles.projectsSection}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.enterprises.detail.projects')}
              </Text>
              {enterprise.projects.map((project) => (
                <Pressable
                  key={project.id}
                  testID={`enterprise-detail-project-${project.id}`}
                  accessibilityRole='button'
                  onPress={() => onOpenProject(project.slug)}
                  style={[
                    styles.projectCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.projectCopy}>
                    <Text style={[styles.projectTitle, { color: palette.text }]}>
                      {project.title}
                    </Text>
                    <Text style={{ color: palette.muted }}>{project.location}</Text>
                  </View>
                  <ChevronRight size={20} color={palette.primaryDeep} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120, gap: 22 },
  backBar: { zIndex: 10 },
  backButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  backText: { fontSize: 14, fontWeight: '800' },
  state: {
    minHeight: 220,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  stateTitle: { fontFamily: 'Sculpin-Bold', fontSize: 22, textAlign: 'center' },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  primaryButtonText: { color: '#effff7', fontSize: 14, fontWeight: '900' },
  hero: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  banner: { alignSelf: 'stretch', height: 140, marginTop: -22, marginHorizontal: -22 },
  about: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 10 },
  description: { fontSize: 15, lineHeight: 22 },
  gallery: { gap: 12 },
  logo: { width: 96, height: 96, borderRadius: 20 },
  logoFallback: {
    width: 96,
    height: 96,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: 'Sculpin-Bold', fontSize: 30, textAlign: 'center', flexShrink: 1 },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 6,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  websiteLink: {
    minHeight: 32,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  websiteText: { fontSize: 13, fontWeight: '800' },
  parentLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  parentText: { fontSize: 13, fontWeight: '800' },
  projectsSection: { gap: 12 },
  sectionTitle: { fontFamily: 'Sculpin-Bold', fontSize: 22 },
  projectCard: {
    minHeight: 82,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  projectCopy: { flex: 1, gap: 5 },
  projectTitle: { fontFamily: 'Sculpin-Bold', fontSize: 18 },
});
