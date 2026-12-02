const assert = require('node:assert/strict');
const test = require('node:test');

const { renderReferralRewardEmail } = require('../dist/index.js');

function render(overrides) {
  return renderReferralRewardEmail({
    locale: 'es-CO',
    recipientName: 'María',
    counterpartName: 'Edward',
    recipientRole: 'referrer',
    recipientAirs: 10,
    counterpartAirs: 10,
    referralUrl: 'https://airs.alternun.co/r/maria',
    ...overrides,
  });
}

test('referral reward emails identify both people and their credited Airs', () => {
  const referrerEmail = render();
  const refereeEmail = render({
    locale: 'th-TH',
    recipientName: 'Edward',
    counterpartName: 'María',
    recipientRole: 'referee',
  });

  assert.equal(referrerEmail.locale, 'es');
  assert.match(referrerEmail.text, /María/);
  assert.match(referrerEmail.text, /Invitaste a Edward a Airs\. Sumaste 10 Airs/);
  assert.equal(refereeEmail.locale, 'th');
  assert.match(refereeEmail.text, /Edward/);
  assert.match(refereeEmail.text, /María/);
  assert.match(refereeEmail.html, /10 Airs/);
  // The brand is written "Airs" everywhere in the email. (brand-guard-ignore)
  for (const email of [referrerEmail, refereeEmail]) {
    assert.doesNotMatch(`${email.subject} ${email.text} ${email.html}`, /AIRS/);
  }
});

test('the v2 email uses the Email03Airs design: banner, mint button and Alternun footer', () => {
  const email = render();
  assert.equal(email.subject, 'Ya llegó tu recompensa en Airs por referido');
  assert.match(email.html, /email\/referral-v2\/banner\.jpg/);
  assert.match(email.html, /email\/welcome-v2\/footer\.jpg/);
  assert.match(email.html, /background-color:#1ee6b4/);
  assert.match(email.html, /¡Tu huella positiva acaba de crecer!/);
  assert.match(email.html, /href="https:\/\/airs\.alternun\.co\/r\/maria"/);
  assert.match(email.text, /Invitar a otra persona: https:\/\/airs\.alternun\.co\/r\/maria/);
  assert.match(email.text, /Equipo Airs/);
});

test('the person who joined gets the welcome version, and blank names read naturally', () => {
  const email = render({ recipientRole: 'referee', recipientName: ' ', counterpartName: null });
  assert.match(email.text, /^¡Tu huella positiva acaba de crecer!\n\nHola:/);
  assert.match(email.text, /Una persona te invitó a Airs/);
  assert.match(email.text, /Te damos la bienvenida\./);
  const english = render({ locale: 'en', recipientName: 'Ana', counterpartName: '<b>Leo</b>' });
  assert.match(english.html, /You invited &lt;b&gt;Leo&lt;\/b&gt; to Airs/);
});
