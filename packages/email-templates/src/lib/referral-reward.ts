import { normalizeEmailLocale, type EmailLocale } from './i18n';

export interface ReferralRewardEmailInput {
  locale?: string | null;
  recipientName?: string | null;
  counterpartName?: string | null;
  recipientRole: 'referrer' | 'referee';
  recipientAirs: number;
  counterpartAirs: number;
  referralUrl?: string | null;
}

export interface ReferralRewardEmail {
  locale: EmailLocale;
  subject: string;
  text: string;
  html: string;
}

const DEFAULT_REFERRAL_URL = 'https://airs.alternun.co/profile';

/** Referral v2 art (Email03Airs design), served from the public media bucket. */
const ASSET_BASE =
  'https://rjebeugdvwbjpaktrrbx.supabase.co/storage/v1/object/public/marketplace-media/email';
const BANNER_URL = `${ASSET_BASE}/referral-v2/banner.jpg`;
/** Email03 uses the same Alternun footer as the welcome email (Email01). */
const FOOTER_URL = `${ASSET_BASE}/welcome-v2/footer.jpg`;
const ALTERNUN_URL = 'https://alternun.io';

type Template = {
  subject: string;
  preview: string;
  title: string;
  greeting: string;
  greetingNoName: string;
  referrer: string;
  referee: string;
  referrerNext: string;
  refereeNext: string;
  cta: string;
  closing: string;
  signature: string;
  reason: string;
  bannerAlt: string;
  /** Used when the other person has no name or email on record. */
  someone: string;
};

// Checked with the Airs language guardrail: the brand is "Airs", the Airs are reputation and
// track record, no financial wording.
const TEMPLATES: Record<EmailLocale, Template> = {
  es: {
    subject: 'Ya llegó tu recompensa en Airs por referido',
    preview: 'Sumaste {{recipientAirs}} Airs con {{counterpartName}}.',
    title: '¡Tu huella positiva acaba de crecer!',
    greeting: 'Hola, {{recipientName}}:',
    greetingNoName: 'Hola:',
    referrer:
      'Invitaste a {{counterpartName}} a Airs. Sumaste {{recipientAirs}} Airs y {{counterpartName}} sumó {{counterpartAirs}} Airs.',
    referee:
      '{{counterpartName}} te invitó a Airs. Sumaste {{recipientAirs}} Airs y {{counterpartName}} sumó {{counterpartAirs}} Airs.',
    referrerNext:
      'Tus Airs no vencen y hacen parte de tu trayectoria. Cada persona que invitas hace crecer la red de impacto positivo.',
    refereeNext: 'Tus Airs no vencen y hacen parte de tu trayectoria. Te damos la bienvenida.',
    cta: 'Invitar a otra persona',
    closing: 'Gracias por hacer crecer la red de impacto positivo.',
    signature: 'Equipo Airs',
    reason: 'Recibes este correo porque tienes una cuenta en Airs.',
    bannerAlt: 'Tu balance de Airs se actualizó',
    someone: 'una persona',
  },
  en: {
    subject: 'Your Airs referral reward is here',
    preview: 'You earned {{recipientAirs}} Airs with {{counterpartName}}.',
    title: 'Your positive footprint just grew!',
    greeting: 'Hi {{recipientName}},',
    greetingNoName: 'Hi,',
    referrer:
      'You invited {{counterpartName}} to Airs. You earned {{recipientAirs}} Airs and {{counterpartName}} earned {{counterpartAirs}} Airs.',
    referee:
      '{{counterpartName}} invited you to Airs. You earned {{recipientAirs}} Airs and {{counterpartName}} earned {{counterpartAirs}} Airs.',
    referrerNext:
      'Your Airs never expire and become part of your track record. Every person you invite grows the positive-impact network.',
    refereeNext: 'Your Airs never expire and become part of your track record. Welcome aboard.',
    cta: 'Invite another friend',
    closing: 'Thank you for growing the positive-impact network.',
    signature: 'The Airs team',
    reason: 'You are receiving this email because you have an Airs account.',
    bannerAlt: 'Your Airs balance was updated',
    someone: 'someone',
  },
  th: {
    subject: 'รางวัล Airs จากการแนะนำของคุณมาถึงแล้ว',
    preview: 'คุณได้รับ {{recipientAirs}} Airs ร่วมกับ {{counterpartName}}',
    title: 'รอยเท้าเชิงบวกของคุณเติบโตขึ้นแล้ว!',
    greeting: 'สวัสดี {{recipientName}}',
    greetingNoName: 'สวัสดี',
    referrer:
      'คุณชวน {{counterpartName}} มาร่วม Airs คุณได้รับ {{recipientAirs}} Airs และ {{counterpartName}} ได้รับ {{counterpartAirs}} Airs',
    referee:
      '{{counterpartName}} ชวนคุณมาร่วม Airs คุณได้รับ {{recipientAirs}} Airs และ {{counterpartName}} ได้รับ {{counterpartAirs}} Airs',
    referrerNext:
      'Airs ของคุณไม่มีวันหมดอายุและเป็นส่วนหนึ่งของเส้นทางของคุณ ทุกคนที่คุณชวนช่วยขยายเครือข่ายผลกระทบเชิงบวก',
    refereeNext: 'Airs ของคุณไม่มีวันหมดอายุและเป็นส่วนหนึ่งของเส้นทางของคุณ ยินดีต้อนรับ',
    cta: 'ชวนเพื่อนอีกคน',
    closing: 'ขอบคุณที่ช่วยขยายเครือข่ายผลกระทบเชิงบวก',
    signature: 'ทีม Airs',
    reason: 'คุณได้รับอีเมลนี้เพราะคุณมีบัญชี Airs',
    bannerAlt: 'ยอด Airs ของคุณอัปเดตแล้ว',
    someone: 'เพื่อนของคุณ',
  },
};

function escapeHtml(value: string): string {
  const escaped: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (char) => escaped[char] ?? char);
}

function interpolate(value: string, params: Record<string, string>): string {
  return value.replace(/\{\{(\w+)\}\}/g, (match, key: string) => params[key] ?? match);
}

/** The body may start with the other person's fallback name ("una persona"). */
function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

const SPACER = '<tr><td style="font-size:0;line-height:0;height:16px" height="16">&nbsp;</td></tr>';
const DIVIDER =
  '<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#bfc3c8">&nbsp;</td></tr></table></td></tr>';
const TEXT_STYLE =
  'padding:0 20px;color:#545454;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.45;text-align:left';

/**
 * The referral reward email (v2): the Email03Airs design from the design team (forest banner
 * "your Airs balance was updated", title, greeting, two paragraphs, mint button, closing and the
 * Alternun footer) with copy that follows the Airs language rules. Each person gets their own
 * version: the one who invited and the one who joined.
 */
export function renderReferralRewardEmail(input: ReferralRewardEmailInput): ReferralRewardEmail {
  const locale = normalizeEmailLocale(input.locale, 'en');
  const template = TEMPLATES[locale];
  const recipientName = blankToNull(input.recipientName);
  const params = {
    recipientName: recipientName ?? '',
    counterpartName: blankToNull(input.counterpartName) ?? template.someone,
    recipientAirs: String(input.recipientAirs),
    counterpartAirs: String(input.counterpartAirs),
  };
  const referrer = input.recipientRole === 'referrer';
  const subject = template.subject;
  const preview = interpolate(template.preview, params);
  const greeting = interpolate(recipientName ? template.greeting : template.greetingNoName, params);
  const body = capitalize(interpolate(referrer ? template.referrer : template.referee, params));
  const next = referrer ? template.referrerNext : template.refereeNext;
  const url = blankToNull(input.referralUrl) ?? DEFAULT_REFERRAL_URL;
  const year = new Date().getUTCFullYear();
  const legal = `© ${year} Alternun Colombia SAS · info@alternun.io`;

  const text = [
    template.title,
    '',
    greeting,
    '',
    body,
    '',
    next,
    '',
    `${template.cta}: ${url}`,
    '',
    template.closing,
    template.signature,
    '',
    legal,
    template.reason,
  ].join('\n');

  const html = `<!doctype html>
<html lang="${locale}">
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;width:100%;background-color:#f0f1f5;-webkit-text-size-adjust:100%;text-size-adjust:100%">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(
      preview
    )}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0f1f5" style="background-color:#f0f1f5">
      <tr>
        <td align="center" style="padding:16px 8px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background-color:#ffffff">
            ${SPACER}
            <tr>
              <td style="padding:0 20px">
                <a href="${escapeHtml(url)}" style="text-decoration:none">
                  <img src="${BANNER_URL}" width="560" alt="${escapeHtml(
    template.bannerAlt
  )}" style="display:block;width:100%;max-width:560px;height:auto;border:0" />
                </a>
              </td>
            </tr>
            ${SPACER}
            ${DIVIDER}
            ${SPACER}
            <tr>
              <td style="padding:0 20px;color:#1c676c;font-family:Tahoma,Geneva,sans-serif;font-size:28px;font-weight:700;line-height:1.3;text-align:center">${escapeHtml(
                template.title
              )}</td>
            </tr>
            ${SPACER}
            ${DIVIDER}
            ${SPACER}
            <tr><td style="${TEXT_STYLE};font-weight:700">${escapeHtml(greeting)}</td></tr>
            ${SPACER}
            <tr><td style="${TEXT_STYLE}">${escapeHtml(body)}</td></tr>
            ${SPACER}
            <tr><td style="${TEXT_STYLE}">${escapeHtml(next)}</td></tr>
            ${SPACER}
            ${SPACER}
            <tr>
              <td style="padding:0 20px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" bgcolor="#1ee6b4" style="border-radius:26px;background-color:#1ee6b4">
                      <a href="${escapeHtml(
                        url
                      )}" target="_blank" rel="noopener" style="display:block;padding:15px 24px;color:#333782;font-family:Verdana,Geneva,sans-serif;font-size:16px;font-weight:700;line-height:1.4;text-decoration:none;border-radius:26px">${escapeHtml(
    template.cta
  )}</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            ${SPACER}
            <tr>
              <td style="padding:0 20px;color:#0f7058;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;line-height:1.3;text-align:center">${escapeHtml(
                template.closing
              )}</td>
            </tr>
            <tr>
              <td style="padding:6px 20px 0 20px;color:#545454;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.3;text-align:center">${escapeHtml(
                template.signature
              )}</td>
            </tr>
            ${SPACER}
            ${SPACER}
            <tr>
              <td style="padding:0 20px">
                <a href="${ALTERNUN_URL}" style="text-decoration:none">
                  <img src="${FOOTER_URL}" width="560" alt="Alternun" style="display:block;width:100%;max-width:560px;height:auto;border:0" />
                </a>
              </td>
            </tr>
            ${SPACER}
            <tr>
              <td style="padding:0 20px;color:#545454;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.4;text-align:center">${escapeHtml(
                legal
              )}</td>
            </tr>
            ${SPACER}
            ${DIVIDER}
            ${SPACER}
            <tr>
              <td style="padding:0 20px 8px 20px;color:#545454;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;text-align:center">${escapeHtml(
                template.reason
              )}</td>
            </tr>
            ${SPACER}
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { locale, subject, text, html };
}
