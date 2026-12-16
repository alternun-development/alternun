import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Building2, ChevronRight, MapPin, Sprout, type LucideProps } from 'lucide-react-native';
import ProgressiveImage from '../common/ProgressiveImage';
import { SCULPIN_FONT_FAMILY } from '../theme/fonts';
import type { DiscoverResultCardProps } from './types';

const BuildingIcon = Building2 as React.FC<LucideProps>;
const ChevronRightIcon = ChevronRight as React.FC<LucideProps>;
const MapPinIcon = MapPin as React.FC<LucideProps>;
const SproutIcon = Sprout as React.FC<LucideProps>;

/**
 * A project or enterprise in the discovery results; opens its public profile.
 * grid: image card · list: wide row with the image beside the text · compact: dense one-line row.
 */
export default function DiscoverResultCard({
  item,
  isDark,
  width,
  view,
  kindLabel,
  onPress,
}: DiscoverResultCardProps): React.JSX.Element {
  const accent = isDark ? '#1de4b4' : '#0d9488';
  const text = isDark ? '#dce5ff' : '#0f172a';
  const muted = isDark ? 'rgba(220,229,255,0.66)' : '#64748b';
  const KindIcon = item.kind === 'project' ? SproutIcon : BuildingIcon;
  const compact = view === 'compact';

  const mediaStyle =
    view === 'grid'
      ? styles.media
      : view === 'list'
      ? [styles.listMedia, { width: width >= 560 ? 180 : 112 }]
      : styles.compactMedia;
  const logoStyle =
    view === 'grid' ? styles.logo : view === 'list' ? styles.listLogo : styles.compactLogo;

  return (
    <Pressable
      testID={`discover-card-${item.kind}-${item.slug}`}
      accessibilityRole='link'
      accessibilityLabel={`${kindLabel}: ${item.title}`}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.card,
        view !== 'grid' && styles.row,
        compact && styles.compactRow,
        {
          width,
          backgroundColor: isDark ? 'rgba(11,18,27,0.94)' : '#ffffff',
          borderColor: hovered ? accent : isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.1)',
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      <View
        style={[
          mediaStyle,
          { backgroundColor: isDark ? 'rgba(30,230,180,0.08)' : 'rgba(13,148,136,0.08)' },
        ]}
      >
        {item.imageUrl ? (
          <ProgressiveImage
            source={{ uri: item.imageUrl }}
            blurhash={item.imageBlurhash}
            accessibilityIgnoresInvertColors
            style={StyleSheet.absoluteFill}
            contentFit='cover'
          />
        ) : item.logoUrl ? (
          <ProgressiveImage
            source={{ uri: item.logoUrl }}
            accessibilityIgnoresInvertColors
            style={logoStyle}
            contentFit='contain'
          />
        ) : (
          <KindIcon size={compact ? 20 : 34} color={accent} strokeWidth={1.6} />
        )}
        {view === 'grid' ? (
          <View style={styles.kindChip}>
            <KindIcon size={13} color='#ffffff' strokeWidth={2.2} />
            <Text style={styles.kindText}>{kindLabel}</Text>
          </View>
        ) : null}
      </View>
      <View
        style={[styles.body, view === 'list' && styles.listBody, compact && styles.compactBody]}
      >
        {view === 'list' ? (
          <View style={styles.kindRow}>
            <KindIcon size={13} color={accent} strokeWidth={2.2} />
            <Text style={[styles.kindRowText, { color: accent }]}>{kindLabel}</Text>
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.title, compact && styles.compactTitle, { color: text }]}
        >
          {item.title}
        </Text>
        {compact ? (
          <Text numberOfLines={1} style={[styles.place, { color: muted }]}>
            {item.place ? `${kindLabel} · ${item.place}` : kindLabel}
          </Text>
        ) : item.place ? (
          <View style={styles.placeRow}>
            <MapPinIcon size={13} color={accent} strokeWidth={2.2} />
            <Text numberOfLines={1} style={[styles.place, { color: muted }]}>
              {item.place}
            </Text>
          </View>
        ) : null}
        {!compact && item.summary ? (
          <Text numberOfLines={2} style={[styles.summary, { color: muted }]}>
            {item.summary}
          </Text>
        ) : null}
      </View>
      {compact ? <ChevronRightIcon size={18} color={accent} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 20,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  compactRow: {
    alignItems: 'center',
    borderRadius: 16,
    paddingRight: 14,
  },
  media: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listMedia: {
    minHeight: 124,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactMedia: {
    width: 48,
    height: 48,
    marginLeft: 10,
    marginVertical: 10,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 92,
    height: 92,
  },
  listLogo: {
    width: 64,
    height: 64,
  },
  compactLogo: {
    width: 32,
    height: 32,
  },
  kindChip: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(6,11,17,0.62)',
  },
  kindText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    padding: 16,
    gap: 6,
  },
  listBody: {
    flex: 1,
    justifyContent: 'center',
  },
  compactBody: {
    flex: 1,
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  kindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kindRowText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  title: {
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 17,
  },
  compactTitle: {
    fontSize: 15,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  place: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  summary: {
    fontSize: 13,
    lineHeight: 19,
  },
});
