import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  ExternalLink,
  Leaf,
  MapPin,
  RotateCcw,
} from 'lucide-react-native';
import AirsIntroVideoCard from '../onboarding/AirsIntroVideoCard';
import ProgressiveImage from '../common/ProgressiveImage';
import MarketplaceProjectComments from './MarketplaceProjectComments';
import type {
  CanvaEmbedSource,
  DetailPalette,
  MarketplaceProjectMedia,
  MarketplaceProjectAlly,
  MarketplacePublicProject,
  Translate,
} from './types';
import { resolveMobileApiBaseUrl } from '../../utils/runtimeConfig';
import { ContactSection, LocationSection } from './ProfileSections';
import HonorAwardCatalogSection from '../honorAwards/HonorAwardCatalogSection';
import { publicValue } from './publicDisplay';
import { AdminEntryButton } from './AdminEntryButton';
import { GallerySlider } from './GallerySlider';
import {
  adminProjectUrl,
  canManageProject,
  type ResolvedAdminAccess,
} from '../../utils/adminAccess';

export class MarketplaceProjectRequestError extends Error {
  constructor(readonly status: number) {
    super(`Marketplace project request failed with ${status}.`);
  }
}

export function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

// Same hosts the admin media editor and the database allow for `canva` media.
const CANVA_EMBED_HOSTS = ['canva.com', 'www.canva.com'];

/** Returns the Canva URL to embed, or null when it is not an allowed HTTPS embed link. */
export function canvaEmbedUrl(item: CanvaEmbedSource): string | null {
  if (!item) return null;
  for (const candidate of [item.embedUrl, item.url]) {
    const safeUrl = safeHttpsUrl(candidate);
    if (!safeUrl) continue;
    const parsed = new URL(safeUrl);
    if (
      !parsed.port &&
      CANVA_EMBED_HOSTS.includes(parsed.hostname) &&
      parsed.searchParams.has('embed')
    ) {
      return safeUrl;
    }
  }
  return null;
}

function CanvaPresentationEmbed({ src, title }: { src: string; title: string }): React.JSX.Element {
  return (
    <View testID='project-detail-canva-embed' style={styles.presentation}>
      {React.createElement('iframe', {
        src,
        title,
        loading: 'lazy',
        sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox',
        allow: 'fullscreen',
        allowFullScreen: true,
        referrerPolicy: 'strict-origin-when-cross-origin',
        style: { border: 0, display: 'block', width: '100%', height: '100%' },
      })}
    </View>
  );
}

export function isDirectVideoUrl(value: string | null | undefined): boolean {
  const safeUrl = safeHttpsUrl(value);
  if (!safeUrl) return false;
  const pathname = new URL(safeUrl).pathname.toLowerCase();
  return ['.mp4', '.webm', '.mov', '.m3u8'].some((extension) => pathname.endsWith(extension));
}

function videoTarget(video: MarketplaceProjectMedia | undefined): {
  directUrl: string | null;
  externalUrl: string | null;
} {
  if (!video) return { directUrl: null, externalUrl: null };
  const embedUrl = safeHttpsUrl(video.embedUrl);
  if (isDirectVideoUrl(embedUrl)) return { directUrl: embedUrl, externalUrl: null };
  const url = safeHttpsUrl(video.url);
  return isDirectVideoUrl(url)
    ? { directUrl: url, externalUrl: null }
    : { directUrl: null, externalUrl: url };
}

export function isPublicProject(value: unknown): value is MarketplacePublicProject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const project = value as Partial<MarketplacePublicProject>;
  return (
    typeof project.id === 'string' &&
    typeof project.slug === 'string' &&
    project.status === 'published' &&
    typeof project.title === 'string' &&
    typeof project.location === 'string' &&
    typeof project.theme === 'string' &&
    typeof project.description === 'string' &&
    typeof project.locale === 'string' &&
    !!project.enterprise &&
    typeof project.enterprise.slug === 'string' &&
    typeof project.enterprise.displayName === 'string' &&
    Array.isArray(project.waysToContribute) &&
    Array.isArray(project.media)
  );
}

export async function loadMarketplaceProject(
  slug: string,
  locale: string,
  signal?: AbortSignal
): Promise<MarketplacePublicProject> {
  const response = await fetch(
    `${resolveMobileApiBaseUrl()}/v1/projects/${encodeURIComponent(
      slug
    )}?locale=${encodeURIComponent(locale)}`,
    { signal }
  );
  if (!response.ok) throw new MarketplaceProjectRequestError(response.status);
  const payload: unknown = await response.json();
  if (!isPublicProject(payload)) throw new MarketplaceProjectRequestError(502);
  return { ...payload, allies: projectAllies((payload as { allies?: unknown }).allies) };
}

/** The allies an API response lists, keeping only well-formed entries with safe logos. */
export function projectAllies(value: unknown): MarketplaceProjectAlly[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): MarketplaceProjectAlly[] => {
    if (!item || typeof item !== 'object') return [];
    const ally = item as Record<string, unknown>;
    if (typeof ally.slug !== 'string' || typeof ally.displayName !== 'string') return [];
    return [
      {
        slug: ally.slug,
        displayName: ally.displayName,
        sector: typeof ally.sector === 'string' ? ally.sector : null,
        logoUrl: typeof ally.logoUrl === 'string' ? safeHttpsUrl(ally.logoUrl) : null,
        ...(typeof ally.logoBlurhash === 'string' ? { logoBlurhash: ally.logoBlurhash } : {}),
        relation: typeof ally.relation === 'string' ? ally.relation : 'partner',
      },
    ];
  });
}

function localizedValue(values: Record<string, string>, locale: string): string {
  return values[locale] ?? Object.values(values).find(Boolean) ?? '';
}

function safeMedia(project: MarketplacePublicProject): MarketplaceProjectMedia[] {
  return project.media
    .filter((item) => item.isActive && safeHttpsUrl(item.url))
    .sort((left, right) => left.sortOrder - right.sortOrder);
}

export function MarketplaceProjectDetailView({
  slug,
  locale,
  palette,
  t,
  loader = loadMarketplaceProject,
  onBack,
  openUrl = async (url) => Linking.openURL(url),
  signedIn = false,
  getSessionToken = () => Promise.resolve(null),
  onSignIn = () => undefined,
  onOpenEnterprise = () => undefined,
  adminUrl = null,
  adminAccess = null,
  onManageProject,
  reduceMotion = false,
}: {
  slug: string;
  locale: string;
  palette: DetailPalette;
  t: Translate;
  loader?: typeof loadMarketplaceProject;
  onBack: () => void;
  openUrl?: (url: string) => Promise<unknown>;
  signedIn?: boolean;
  getSessionToken?: () => Promise<string | null>;
  onSignIn?: () => void;
  onOpenEnterprise?: (slug: string) => void;
  /** Admin panel origin when the viewer holds an admin role; null hides the entry point. */
  adminUrl?: string | null;
  /** The viewer's admin roles; the link shows only for projects they can manage. */
  adminAccess?: ResolvedAdminAccess | null;
  /** Opens the in-app manage view; without it the link opens the admin console. */
  onManageProject?: (projectId: string) => void;
  /** Off when the person turned animations off: no zoom on the gallery photo in focus. */
  reduceMotion?: boolean;
}): React.JSX.Element {
  const [project, setProject] = useState<MarketplacePublicProject | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  const [requestVersion, setRequestVersion] = useState(0);
  const [videoMuted, setVideoMuted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setProject(null);
    setState('loading');
    void loader(slug, locale, controller.signal)
      .then((nextProject) => {
        if (controller.signal.aborted) return;
        setProject(nextProject);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof MarketplaceProjectRequestError && error.status === 404
            ? 'not-found'
            : 'error'
        );
      });
    return () => controller.abort();
  }, [loader, locale, requestVersion, slug]);

  const media = useMemo(() => (project ? safeMedia(project) : []), [project]);
  const logo = media.find((item) => item.kind === 'logo');
  const cover = media.find((item) => item.kind === 'cover');
  const gallery = media.filter((item) => item.kind === 'gallery_image');
  // Same slider as the enterprise page: one photo at a time, with arrows and dots.
  const galleryImages = gallery.flatMap((item) => {
    const url = safeHttpsUrl(item.url);
    return url
      ? [
          {
            url,
            altText: localizedValue(item.altText, project?.locale ?? locale),
            blurhash: item.blurhash,
          },
        ]
      : [];
  });
  const video = media.find((item) => item.kind === 'video');
  const resolvedVideo = videoTarget(video);
  const canva = media.find((item) => item.kind === 'canva');
  const canvaEmbed = Platform.OS === 'web' ? canvaEmbedUrl(canva) : null;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      testID='project-detail'
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      // The way back stays at the top while the page scrolls.
      stickyHeaderIndices={[0]}
    >
      <View
        testID='project-detail-back-bar'
        style={[styles.backBar, { backgroundColor: palette.background }]}
      >
        <Pressable accessibilityRole='button' onPress={onBack} style={styles.backButton}>
          <ArrowLeft size={18} color={palette.primaryDeep} />
          <Text style={[styles.backText, { color: palette.primaryDeep }]}>
            {t('explorer.detail.back')}
          </Text>
        </Pressable>
      </View>

      {state === 'loading' ? (
        <View
          testID='project-detail-loading'
          style={[styles.stateCard, { borderColor: palette.border }]}
        >
          <View style={[styles.skeletonWide, { backgroundColor: palette.mist }]} />
          <View style={[styles.skeletonShort, { backgroundColor: palette.mist }]} />
          <Text style={{ color: palette.muted }}>{t('explorer.detail.loading')}</Text>
        </View>
      ) : state === 'not-found' ? (
        <View
          testID='project-detail-not-found'
          style={[styles.stateCard, { borderColor: palette.border }]}
        >
          <Leaf size={30} color={palette.primary} />
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            {t('explorer.detail.unavailable')}
          </Text>
        </View>
      ) : state === 'error' ? (
        <View
          testID='project-detail-error'
          style={[styles.stateCard, { borderColor: palette.border }]}
        >
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            {t('explorer.detail.error')}
          </Text>
          <Pressable
            testID='project-detail-retry'
            accessibilityRole='button'
            onPress={() => setRequestVersion((value) => value + 1)}
            style={[styles.primaryButton, { backgroundColor: palette.fill }]}
          >
            <RotateCcw size={16} color='#effff7' />
            <Text style={styles.primaryButtonText}>{t('explorer.detail.retry')}</Text>
          </Pressable>
        </View>
      ) : project ? (
        <>
          <View
            style={[styles.hero, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            {(onManageProject !== undefined || adminUrl !== null) &&
            canManageProject(adminAccess, project) ? (
              <AdminEntryButton
                testID='project-detail-admin'
                label={t('explorer.admin.manageProject')}
                url={
                  onManageProject ? `/manage/${project.id}` : adminProjectUrl(project.id, adminUrl!)
                }
                color={palette.primaryDeep}
                borderColor={palette.border}
                floating
                backgroundColor={palette.surface}
                openUrl={
                  onManageProject ? () => Promise.resolve(onManageProject(project.id)) : openUrl
                }
              />
            ) : null}
            {cover ? (
              <ProgressiveImage
                testID='project-detail-cover'
                source={{ uri: safeHttpsUrl(cover.url)! }}
                blurhash={cover.blurhash}
                accessibilityLabel={localizedValue(cover.altText, project.locale) || project.title}
                style={styles.cover}
                contentFit='cover'
              />
            ) : null}
            <View style={styles.heroCopy}>
              {logo ? (
                <ProgressiveImage
                  testID='project-detail-logo'
                  source={{ uri: safeHttpsUrl(logo.url)! }}
                  blurhash={logo.blurhash}
                  accessibilityLabel={
                    localizedValue(logo.altText, project.locale) || project.enterprise.displayName
                  }
                  style={styles.logo}
                  contentFit='contain'
                />
              ) : null}
              {project.enterprise.listed !== false ? (
                <Pressable
                  testID='project-detail-enterprise'
                  accessibilityRole='button'
                  onPress={() => onOpenEnterprise(project.enterprise.slug)}
                  style={styles.enterpriseLink}
                >
                  <Building2 size={16} color={palette.primaryDeep} />
                  <Text style={[styles.enterpriseName, { color: palette.primaryDeep }]}>
                    {project.enterprise.displayName}
                  </Text>
                </Pressable>
              ) : null}
              <Text style={[styles.theme, { color: palette.primary }]}>{project.theme}</Text>
              <Text style={[styles.title, { color: palette.text }]}>{project.title}</Text>
              {project.alternateName ? (
                <Text testID='project-detail-alternate-name' style={{ color: palette.muted }}>
                  {project.alternateName}
                </Text>
              ) : null}
              {publicValue(project.location) ? (
                <View style={styles.locationRow}>
                  <MapPin size={16} color={palette.muted} />
                  <Text style={{ color: palette.muted }}>{project.location.trim()}</Text>
                </View>
              ) : null}
              <Text style={[styles.description, { color: palette.muted }]}>
                {project.description}
              </Text>
            </View>
          </View>

          {/* Ways to take part are free text with nothing to open, so they read as a list,
              not as pill-shaped chips that look pressable. */}
          {project.waysToContribute.length ? (
            <View testID='project-detail-ways' style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.detail.waysToContribute')}
              </Text>
              <View style={styles.ways}>
                {project.waysToContribute.map((way) => (
                  <View key={way} style={styles.way}>
                    <Leaf size={15} color={palette.primary} />
                    <Text style={[styles.wayText, { color: palette.text }]}>{way}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {project.allies?.length ? (
            <View testID='project-detail-allies' style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.detail.allies')}
              </Text>
              <View style={styles.allies}>
                {project.allies.map((ally) => (
                  <Pressable
                    key={ally.slug}
                    testID={`project-detail-ally-${ally.slug}`}
                    accessibilityRole='link'
                    accessibilityLabel={ally.displayName}
                    onPress={() => onOpenEnterprise(ally.slug)}
                    style={({ pressed }) => [
                      styles.allyCard,
                      {
                        borderColor: palette.border,
                        backgroundColor: pressed ? palette.mist : palette.surface,
                      },
                    ]}
                  >
                    <View style={[styles.allyLogo, { borderColor: palette.border }]}>
                      {ally.logoUrl ? (
                        <ProgressiveImage
                          source={{ uri: ally.logoUrl }}
                          blurhash={ally.logoBlurhash}
                          accessibilityLabel={ally.displayName}
                          style={styles.allyLogoImage}
                          contentFit='contain'
                        />
                      ) : (
                        <Building2 size={22} color={palette.primaryDeep} />
                      )}
                    </View>
                    <View style={styles.allyCopy}>
                      <Text numberOfLines={1} style={[styles.allyName, { color: palette.text }]}>
                        {ally.displayName}
                      </Text>
                      <Text numberOfLines={1} style={[styles.allyMeta, { color: palette.muted }]}>
                        {[
                          t(`explorer.detail.allyRelation.${ally.relation}`),
                          publicValue(ally.sector ?? ''),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={palette.primaryDeep} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {galleryImages.length ? (
            <View testID='project-detail-gallery' style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.detail.gallery')}
              </Text>
              <GallerySlider
                images={galleryImages}
                fallbackAlt={project.title}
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

          {resolvedVideo.directUrl ? (
            <View testID='project-detail-video' style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {t('explorer.detail.video')}
              </Text>
              <AirsIntroVideoCard
                videoUri={resolvedVideo.directUrl}
                isMuted={videoMuted}
                isScreenFocused
                shouldPlayMainTrack
                showControls
                controlsIconOnly={false}
                onToggleMute={() => setVideoMuted((value) => !value)}
                style={styles.video}
              />
            </View>
          ) : null}

          {resolvedVideo.externalUrl ? (
            <Pressable
              testID='project-detail-video-external'
              accessibilityRole='link'
              onPress={() => void openUrl(resolvedVideo.externalUrl!)}
              style={[styles.primaryButton, { backgroundColor: palette.fill }]}
            >
              <Text style={styles.primaryButtonText}>{t('explorer.detail.openVideo')}</Text>
              <ExternalLink size={16} color='#effff7' />
            </Pressable>
          ) : null}

          {canvaEmbed ? (
            <CanvaPresentationEmbed
              src={canvaEmbed}
              title={t('explorer.detail.presentationTitle', { project: project.title })}
            />
          ) : canva ? (
            <Pressable
              testID='project-detail-canva'
              accessibilityRole='link'
              onPress={() => void openUrl(safeHttpsUrl(canva.url)!)}
              style={[styles.primaryButton, { backgroundColor: palette.fill }]}
            >
              <Text style={styles.primaryButtonText}>{t('explorer.detail.openPresentation')}</Text>
              <ExternalLink size={16} color='#effff7' />
            </Pressable>
          ) : null}

          <HonorAwardCatalogSection
            source={{ kind: 'project', slug: project.slug }}
            c={{
              text: palette.text,
              muted: palette.muted,
              border: palette.border,
              accent: palette.primaryDeep,
            }}
          />
          <LocationSection location={project.locationDetails} palette={palette} t={t} />
          <ContactSection
            contact={project.publicContact}
            palette={palette}
            t={t}
            openUrl={openUrl}
          />

          <MarketplaceProjectComments
            slug={project.slug}
            locale={locale}
            palette={palette}
            t={t}
            signedIn={signedIn}
            getSessionToken={getSessionToken}
            onSignIn={onSignIn}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120, gap: 24 },
  backBar: { zIndex: 10 },
  backButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  backText: { fontSize: 14, fontWeight: '800' },
  stateCard: {
    minHeight: 220,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  stateTitle: { fontFamily: 'Sculpin-Bold', fontSize: 22, textAlign: 'center' },
  skeletonWide: { width: '90%', height: 18, borderRadius: 9 },
  skeletonShort: { width: '55%', height: 14, borderRadius: 7 },
  hero: { overflow: 'hidden', borderWidth: 1, borderRadius: 24 },
  cover: { width: '100%', aspectRatio: 16 / 9 },
  heroCopy: { padding: 20, gap: 10 },
  logo: { width: 76, height: 76, borderRadius: 16 },
  enterpriseLink: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
  },
  enterpriseName: { fontSize: 14, fontWeight: '900' },
  theme: { fontSize: 11, fontWeight: '900', letterSpacing: 1.1, textTransform: 'uppercase' },
  title: { fontFamily: 'Sculpin-Bold', fontSize: 30, lineHeight: 34 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  description: { fontSize: 15, lineHeight: 23 },
  section: { gap: 12 },
  allies: { gap: 10 },
  allyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  allyLogo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  allyLogoImage: { width: 46, height: 46 },
  allyCopy: { flex: 1, minWidth: 0, gap: 2 },
  allyName: { fontFamily: 'Sculpin-Bold', fontSize: 16 },
  allyMeta: { fontSize: 13 },
  sectionTitle: { fontFamily: 'Sculpin-Bold', fontSize: 21 },
  ways: { gap: 8 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wayText: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
  video: { width: '100%', height: 220, borderRadius: 18, overflow: 'hidden' },
  presentation: { width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden' },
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
});
