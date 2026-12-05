import { marketplaceCopy } from './copy';

/** The ally desk in the panel: the same products, awards and rules as the desk in the app. */
export interface HonorDeskProduct {
  id: string;
  enterpriseId: string;
  name: string;
  /** The award's Airs per night: the award is the single source. */
  airsPerUnit: number;
  recipeId: string;
}

export interface HonorDeskAward {
  recipe: { id: string; title: string; eventName: string | null; airsAmount: number };
  partner: { displayName: string } | null;
}

export interface HonorDesk {
  products: HonorDeskProduct[];
  manualAirs: boolean;
  awards: HonorDeskAward[];
  canEditAirs: boolean;
}

export type HonorDeskSendResult =
  | { kind: 'grant'; grantId: string }
  | { kind: 'airs_report'; reportId: string; reportStatus: string; airsAmount: number };

export interface HonorDeskValues {
  choice: string;
  nights: string;
  email: string;
  recipientName: string;
  reference: string;
}

export interface HonorDeskChoice {
  value: string;
  label: string;
  airsPerNight: number;
}

export const emptyHonorDesk: HonorDeskValues = {
  choice: '',
  nights: '1',
  email: '',
  recipientName: '',
  reference: '',
};

export function honorDeskPath(enterpriseId: string): string {
  return `/v1/admin/enterprises/${encodeURIComponent(enterpriseId)}/honor-awards/desk`;
}

export function honorDeskGrantsPath(enterpriseId: string): string {
  return `/v1/admin/enterprises/${encodeURIComponent(enterpriseId)}/honor-awards/grants`;
}

function awardLabel(award: HonorDeskAward): string {
  return [award.recipe.title, award.recipe.eventName].filter(Boolean).join(' · ');
}

/** Products when the ally has them (each gives its award); otherwise the awards themselves. */
export function honorDeskChoices(desk: HonorDesk): HonorDeskChoice[] {
  if (desk.products.length > 0) {
    return desk.products.map((product) => {
      const award = desk.awards.find((item) => item.recipe.id === product.recipeId);
      return {
        value: product.id,
        label: award ? `${product.name} · ${awardLabel(award)}` : product.name,
        airsPerNight: award?.recipe.airsAmount ?? product.airsPerUnit,
      };
    });
  }
  return desk.awards.map((award) => ({
    value: award.recipe.id,
    label: awardLabel(award),
    airsPerNight: award.recipe.airsAmount,
  }));
}

function nightsOf(values: HonorDeskValues): number {
  return /^\d+$/.test(values.nights.trim()) ? Number(values.nights.trim()) : Number.NaN;
}

/** Airs the person receives: the award's Airs per night times the nights. */
export function honorDeskTotal(desk: HonorDesk, values: HonorDeskValues): number {
  const choice = honorDeskChoices(desk).find((item) => item.value === values.choice);
  const nights = nightsOf(values);
  return choice && Number.isInteger(nights) ? choice.airsPerNight * nights : 0;
}

export function validateHonorDesk(desk: HonorDesk, values: HonorDeskValues): string | null {
  if (!honorDeskChoices(desk).some((item) => item.value === values.choice)) return 'choice';
  const nights = nightsOf(values);
  if (!Number.isInteger(nights) || nights < 1 || nights > 30) return 'nights';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) return 'email';
  return null;
}

export function buildHonorDeskBody(
  desk: HonorDesk,
  values: HonorDeskValues
): Record<string, unknown> {
  const recipientName = values.recipientName.trim();
  const reference = values.reference.trim();
  return {
    ...(desk.products.length > 0 ? { productId: values.choice } : { recipeId: values.choice }),
    nights: nightsOf(values),
    email: values.email.trim().toLowerCase(),
    ...(recipientName ? { recipientName } : {}),
    ...(reference ? { reference } : {}),
  };
}

/** What the send did, in the words of the panel. */
export function honorDeskSentMessage(result: HonorDeskSendResult): string {
  const sent = marketplaceCopy.honorDesk.sent;
  if (result.kind === 'grant') return sent.grant;
  if (result.reportStatus === 'released') return sent.released(result.airsAmount);
  return result.reportStatus === 'pending_approval' ? sent.pending_approval : sent.awaiting_claim;
}
