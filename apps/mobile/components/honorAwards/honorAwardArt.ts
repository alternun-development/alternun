/* eslint-disable @typescript-eslint/no-var-requires -- Metro requires static asset paths. */
import type { ImageSourcePropType } from 'react-native';
import type { HonorAwardTier } from '../../utils/honorAwards';
import type { HonorPresetArt } from './honorAwards.types';

/**
 * Art from the "Galardones de honor" design file (Propuesta Badges V3), bundled with the app:
 * the holographic foil of the cards and, per art preset, the medal of each tier and the photo
 * of the card back. Recipes with their own image URLs override these.
 */
export const HONOR_FOIL = require('../../assets/badges/honor/foil.webp') as ImageSourcePropType;

/** The "Airs · By Alternun" mark at the foot of the card back. */
export const HONOR_AIRS_LOGO = require('../../assets/AIRS-logo-dark-2x.png') as ImageSourcePropType;

/** The Swing Golf mark of the Manglar Verde cards: ink for the foil, white for the grass. */
const SWING_GOLF_MARK = {
  dark: require('../../assets/badges/honor/swing-golf/mark-dark.webp') as ImageSourcePropType,
  light: require('../../assets/badges/honor/swing-golf/mark-light.webp') as ImageSourcePropType,
};

const MANGLAR_VERDE_ART: HonorPresetArt = {
  partnerMark: SWING_GOLF_MARK,
  badge: {
    generic: require('../../assets/badges/honor/manglar-verde/generic.webp') as ImageSourcePropType,
    gold: require('../../assets/badges/honor/manglar-verde/gold.webp') as ImageSourcePropType,
    silver: require('../../assets/badges/honor/manglar-verde/silver.webp') as ImageSourcePropType,
    bronze: require('../../assets/badges/honor/manglar-verde/bronze.webp') as ImageSourcePropType,
  },
  // Grey versions for medals not claimed yet (filters are not available on every platform).
  badgeGray: {
    generic:
      require('../../assets/badges/honor/manglar-verde/generic-gray.webp') as ImageSourcePropType,
    gold: require('../../assets/badges/honor/manglar-verde/gold-gray.webp') as ImageSourcePropType,
    silver:
      require('../../assets/badges/honor/manglar-verde/silver-gray.webp') as ImageSourcePropType,
    bronze:
      require('../../assets/badges/honor/manglar-verde/bronze-gray.webp') as ImageSourcePropType,
  },
  back: require('../../assets/badges/honor/manglar-verde/back.webp') as ImageSourcePropType,
};

/**
 * "Viajero del Gaira" (Hoteles Taybo with the Fundación Río Gaira): the final files of design A
 * ("Badges Taybo PNG", 2-Dec-2026). One enamel medal per hotel, its finished front (title, medal
 * and hotel mark) with the medal in grey for a mission not held yet, and its finished back
 * (hotel mark and text, its Airs chip erased); the app draws the Airs chip and the obtained date
 * on that back. A stay gives the Airs per night.
 */
const GAIRA_MARK = {
  dark: require('../../assets/badges/honor/viajero-del-gaira/mark-taybo-dark.webp') as ImageSourcePropType,
  light:
    require('../../assets/badges/honor/viajero-del-gaira/mark-taybo-light.webp') as ImageSourcePropType,
};

/** Where the design file drew the Airs chip of the Viajero del Gaira backs. */
const GAIRA_AIRS_BOX = { left: 0.0657, top: 0.8272, width: 0.2997, height: 0.0605 };

function viajeroDelGaira(art: {
  badge: ImageSourcePropType;
  badgeGray: ImageSourcePropType;
  frontCard: ImageSourcePropType;
  frontCardGray: ImageSourcePropType;
  backCard: ImageSourcePropType;
}): HonorPresetArt {
  const { badge, badgeGray, frontCard, frontCardGray, backCard } = art;
  return {
    badge: { generic: badge, gold: badge, silver: badge, bronze: badge },
    badgeGray: { generic: badgeGray, gold: badgeGray, silver: badgeGray, bronze: badgeGray },
    back: require('../../assets/badges/honor/viajero-del-gaira/back.webp') as ImageSourcePropType,
    frontCard,
    frontCardGray,
    backCard,
    backCardAirsBox: GAIRA_AIRS_BOX,
    airsPerNight: true,
    partnerMark: GAIRA_MARK,
  };
}

export const HONOR_PRESET_ART: Readonly<Record<string, HonorPresetArt | undefined>> = {
  gaira_taybo_beach: viajeroDelGaira({
    badge: require('../../assets/badges/honor/viajero-del-gaira/beach.webp') as ImageSourcePropType,
    badgeGray:
      require('../../assets/badges/honor/viajero-del-gaira/beach-gray.webp') as ImageSourcePropType,
    frontCard:
      require('../../assets/badges/honor/viajero-del-gaira/beach-front.webp') as ImageSourcePropType,
    frontCardGray:
      require('../../assets/badges/honor/viajero-del-gaira/beach-front-gray.webp') as ImageSourcePropType,
    backCard:
      require('../../assets/badges/honor/viajero-del-gaira/beach-back.webp') as ImageSourcePropType,
  }),
  gaira_villa_roca: viajeroDelGaira({
    badge:
      require('../../assets/badges/honor/viajero-del-gaira/villa-roca.webp') as ImageSourcePropType,
    badgeGray:
      require('../../assets/badges/honor/viajero-del-gaira/villa-roca-gray.webp') as ImageSourcePropType,
    frontCard:
      require('../../assets/badges/honor/viajero-del-gaira/villa-roca-front.webp') as ImageSourcePropType,
    frontCardGray:
      require('../../assets/badges/honor/viajero-del-gaira/villa-roca-front-gray.webp') as ImageSourcePropType,
    backCard:
      require('../../assets/badges/honor/viajero-del-gaira/villa-roca-back.webp') as ImageSourcePropType,
  }),
  gaira_hoteles_taybo: viajeroDelGaira({
    badge: require('../../assets/badges/honor/viajero-del-gaira/taybo.webp') as ImageSourcePropType,
    badgeGray:
      require('../../assets/badges/honor/viajero-del-gaira/taybo-gray.webp') as ImageSourcePropType,
    frontCard:
      require('../../assets/badges/honor/viajero-del-gaira/taybo-front.webp') as ImageSourcePropType,
    frontCardGray:
      require('../../assets/badges/honor/viajero-del-gaira/taybo-front-gray.webp') as ImageSourcePropType,
    backCard:
      require('../../assets/badges/honor/viajero-del-gaira/taybo-back.webp') as ImageSourcePropType,
  }),
  gaira_taybo_kai: viajeroDelGaira({
    badge: require('../../assets/badges/honor/viajero-del-gaira/kai.webp') as ImageSourcePropType,
    badgeGray:
      require('../../assets/badges/honor/viajero-del-gaira/kai-gray.webp') as ImageSourcePropType,
    frontCard:
      require('../../assets/badges/honor/viajero-del-gaira/kai-front.webp') as ImageSourcePropType,
    frontCardGray:
      require('../../assets/badges/honor/viajero-del-gaira/kai-front-gray.webp') as ImageSourcePropType,
    backCard:
      require('../../assets/badges/honor/viajero-del-gaira/kai-back.webp') as ImageSourcePropType,
  }),
  /** Medalla Torneo (Medalla_Torneo_Swing_Golf_V4): holographic front. */
  golf_mangrove: MANGLAR_VERDE_ART,
  /** Medalla Comunidad Swing Golf (Medalla_Comunidad_Swing_Golf_V4): the same medal on grass. */
  golf_mangrove_community: {
    ...MANGLAR_VERDE_ART,
    front: require('../../assets/badges/honor/manglar-verde/grass.webp') as ImageSourcePropType,
    frontInk: 'light',
  },
};

/** The bundled medal of a preset and tier (in grey when asked), if the design file has one. */
export function presetBadge(
  preset: string | null | undefined,
  tier: HonorAwardTier,
  gray = false
): ImageSourcePropType | null {
  if (!preset) return null;
  const art = HONOR_PRESET_ART[preset];
  return (gray ? art?.badgeGray?.[tier] : art?.badge[tier]) ?? null;
}

/** The bundled art of a preset, if any. */
export function presetArt(preset: string | null | undefined): HonorPresetArt | null {
  return preset ? HONOR_PRESET_ART[preset] ?? null : null;
}

/** The bundled back photo of a preset, if any. */
export function presetBack(preset: string | null | undefined): ImageSourcePropType | null {
  if (!preset) return null;
  return HONOR_PRESET_ART[preset]?.back ?? null;
}
