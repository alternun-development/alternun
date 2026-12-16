---
name: explorer-entry-points-and-foundations
title: Paths into the explorer, partner logos on the landing and foundation profiles
priority: p1
status: in-progress
owner: edcalderon
area: [mobile, api, data]
created: 2026-12-15
issue: https://github.com/alternun-development/alternun/issues/336
release: v1.2.45 / v1.2.46 (1, 4 and side findings); production waits on release PR #337
depends_on: []
---

# Paths into the explorer, partner logos on the landing and foundation profiles

Source: internal product proposal of 14-Dec-2026 (four changes to the app and the landing), reviewed
against the public v1.2.44. The proposal stays internal; this spec tracks what has to change in code.
Partner names, agreement status and logo permissions are tracked internally, never in this repo.

Legend: `[x]` done and committed, `[~]` code done but needs a commit, deploy, content or decision,
`[ ]` todo.

**Status (2026-12-16, checked against the code and the deployed APIs):** 1, 4 and the side
findings are committed on `develop` (e936a968, 374dda33, 69ad3282) and run on testnet (API 1.2.46).
Production still runs v1.2.44: release PR #337 (v1.2.46) has every CI check green and waits for the
merge. 2 and 3 have not started; they wait on the decisions below.

Suggested order: 1 and 4 together (small, both lead to the explorer), then 2 (needs logos and
written permission), then 3 (data-model change).

## What the code has today

- Landing (`components/landing/PublicLandingPage.tsx`, hero in
  `components/onboarding/AirsIntroExperience.tsx`): hero buttons "How it works" and "Join now"; the
  header nav only scrolls to landing sections; every benefit card button calls `onSignIn`. No link to
  `/explore`.
- Explorer (`app/explore.tsx`): public, no session needed. Tabs `projects | enterprises` kept in local
  state; only `?intent=` is read from the URL. Detail pages (`/explore/[slug]`,
  `/explore/enterprise/[slug]`) are public too and already send `next=/explore/<slug>` to `/auth`.
- Dashboard (`/`, `components/dashboard/Dashboard.tsx`): `HeroStats` (balance, tier) then activity,
  leaderboard and summary cards. The only way to the explorer is the TopNav menu.
- Membership marquee (`MembresiaSection`, `components/landing/membershipMarquee.ts`): two rows of
  bundled Airs symbols moving in opposite directions; sizes and speed come from pure helpers.
- Data: `public.enterprises` and `public.projects` already have `partnership_status`
  (`structuring | in_conversation | onboarding | pilot | postponed | signed`) and `logo_url`. There is
  no foundation/organization entity: foundations are loaded as projects.
- No product analytics in the mobile app, so there is no baseline for the funnel metrics the proposal
  asks for.

## 1. Dashboard → explorer button ("Quiero sumar Airs hoy")

- [x] Primary button right under the balance (`HeroStats`), visible without scrolling on a phone
      (`components/dashboard/EarnAirsCta.tsx`).
- [x] Animated: a glass capsule that condenses into the official Airs symbol (asset 9 dark /
      asset 11 light, never redrawn or rotated) on hover or focus and blooms on press before opening
      the explorer; static with the system's reduced motion or the app's motion level below "full".
- [x] Opens `/explore?tab=enterprises`; the Projects tab stays one tap away.
- [x] Zero-Airs state: title + text with the same button as the only action.
- [x] Explorer reads `?tab=projects|enterprises` (also usable from the landing and emails).
- [x] Tests for the button, the zero state and the `tab` param.
- [ ] Tap event for the funnel — **blocked on choosing an analytics tool** (see Decisions).

| Place                 | es                                                                   | en                                                                |
| --------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Button                | Quiero sumar Airs hoy                                                | Earn Airs today                                                   |
| Line under the button | Encuentra los aliados y proyectos donde tu próxima acción suma Airs. | Find the partners and projects where your next action earns Airs. |
| Empty state title     | Tu trayectoria empieza con tu primera acción                         | Your track record starts with your first action                   |
| Empty state text      | Todavía no tienes Airs. Mira dónde sumar los primeros.               | You don't have Airs yet. See where to earn your first ones.       |

## 2. Partner logos on the landing

- [ ] New section after "How it works" and before the discovery section: two rows of moving logos, foundations
      and projects on top, enterprises below, opposite directions (reuse the membership marquee
      helpers).
- [ ] Each logo links to its explorer profile.
- [ ] Single-tint logos; full colour on hover (web). Pause on hover; no motion when the OS asks for
      reduced motion. Fewer than six logos in a row → static, centred row, no repeats.
- [ ] Source of truth: only `partnership_status = 'signed'` **and** an explicit logo-permission flag
      set from the admin panel (new column, e.g. `landing_logo_consent_at`), so no logo goes out
      without an agreement and written permission. Public API endpoint returns only those rows.
- [ ] Admin panel: toggle for the logo permission on enterprise and project.
- [ ] Content: single-tint logo per partner (SVG or transparent PNG) — uploaded by the team.

| Place         | es                                                                                                             | en                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Title         | Con quiénes sumas Airs                                                                                         | Who you earn Airs with                                                                                              |
| Text          | Empresas que aportan, a su nombre, a proyectos de impacto positivo, y las fundaciones que los llevan adelante. | Companies that contribute, in their own name, to positive-impact projects, and the foundations that carry them out. |
| Top row label | Fundaciones y proyectos                                                                                        | Foundations and projects                                                                                            |
| Bottom row    | Empresas aliadas                                                                                               | Partner companies                                                                                                   |
| Button        | Ver todos en el explorador                                                                                     | See them all in the explorer                                                                                        |

## 3. Foundations with their own profile, even without projects

Needs a design pass before code (data model + migration of existing foundation-projects).

- [ ] Design: new `foundations` entity (proposal's preference, mirrors enterprises) vs. an
      "organization" field on projects. A foundation has zero, one or many projects.
- [ ] Route `/explore/foundation/[slug]` (English segment, add `foundation` to the route allowlist).
- [ ] Third explorer tab "Fundaciones".
- [ ] Profile: logo, name, location, what it does, territory, its projects in Airs, enterprises that
      contribute to it.
- [ ] No contributing enterprise → tag "Busca aliados para crecer" + two actions (people: notify me;
      enterprises: opens the existing "Enroll my company" form with the foundation pre-selected).
- [ ] Migrate the foundations that today live as projects into foundation + project, keeping their
      current URLs working (redirect).
- [ ] Space reserved for direct contributions, **not active** (rules, invoicing and legal are a
      separate leadership decision).
- [ ] Who creates the profile: self-service with team review (like "Propose a project") or admin only
      — **decision**.
- [ ] "Notify me" needs a per-profile follow/notification mechanism — today notifications are per
      user/event, not per profile follow.

| Place                       | es                                                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Tab                         | Fundaciones                                                                                                                               |
| Line under the tab          | Organizaciones que cuidan su territorio                                                                                                   |
| Card tag                    | Busca aliados para crecer                                                                                                                 |
| Profile text without allies | Esta fundación busca aliados para crecer. Cuando una empresa aporte, a su nombre, a su trabajo, aquí vas a ver dónde sumar Airs con ella. |
| Button for people           | Avísame cuando pueda sumar Airs aquí                                                                                                      |
| Button for enterprises      | Quiero que mi empresa la apoye                                                                                                            |
| Banner at the explorer end  | ¿Lideras una fundación? Crea su perfil en Airs y conéctala con empresas que quieran aportar.                                              |

"Busca aliados para crecer" says the foundation is on the platform, not that it is an Airs partner.
Its profile is published only with its written authorization.

## 4. Discover where to earn Airs from the landing, without an account

Revised several times on 2026-12-15 from product feedback: a small "Discover" button that takes you
to the search instead of the long hero text, the landing's "How to build your Airs Score" cards
rebuilt as a real search over the catalog, and a dedicated public page.

- [x] Hero: a small "Descubre / Discover" button under "How it works" and "Join now"
      (`components/onboarding/HeroDiscoverButton.tsx`). At rest a glass circle with a magnifier and a
      soft pulsing ring; hover or focus opens it into a pill with the label and an arrow. A tap smooth
      scrolls to the landing's discovery section, then focuses its search with a mint ring that closes
      onto the field. The scroll is measured on screen at the tap (`scrollToMeasured`), not from stored
      offsets, and corrects once on arrival. No motion with reduced motion or the app's motion level
      below "full" (shared `components/common/useFullMotion.ts`, also used by the Dashboard button).
- [x] Header nav: the fourth item is "Dónde sumar Airs" and scrolls to the discovery section.
- [x] Landing section "Descubre dónde sumar Airs" replaces the four static benefit cards
      (`components/discover/DiscoverBrowser.tsx`):
  - search over title, place, region, sector and summary (accent-insensitive);
  - a filters icon inside the field opens a drawer (`DiscoverFiltersDrawer.tsx`; side panel on
    wide screens, bottom sheet on phones) with type, region (department), project category,
    company sector and sort (suggested, A–Z, Z–A), each option with its count; changes apply live,
    the footer shows "Ver resultados (N)", and a badge on the icon counts the active filters;
  - view tray on the same line and the same height as the field: grid, list, compact (shared
    `ViewModeTray`, same icons and labels as the explorer);
  - pagination with the explorer's page sizes: grid 2 × 2, list 3, compact 6;
  - one summary row, stacked on phones: an "Explorar todo" card with the number of published
    profiles, beside the global Airs counter in the same card style.
- [x] Public page `/discover` (`app/discover.tsx`): its own light header with the landing's
      actions (`PublicHeaderActions`: "Ingresar / Crear cuenta" pill, "Iniciar sesión" on
      phones, or "Ir a mi Dashboard"; settings button with the same theme / language / more-settings
      menu), the same search, filters, views and pagination, a sign-up card, footer. Content uses the
      centred 1200 px column on wide screens. `?q=` and `?kind=project|enterprise` open a search
      directly.
- [x] Data: the projects loader now also carries `region` from `locationDetails.department`;
      companies use `location.department`.
- [x] Explorer signed out: thin banner at the top inviting to create the account (`/auth`, returning
      to the explorer).
- [x] The Airs logo in the top bar was announced as "Return to dashboard" in fixed English (the
      proposal read it as a floating button). Its label is now translated and follows where it leads:
      "Ir a mi Dashboard" signed in, "Ir al inicio" signed out (`navigation.logoDashboard|logoHome`).
- [x] Discovery and the explorer load every page of the public catalog (the API caps a page at
      50), so search, filters and counts see every published profile (69ad3282).
- [x] Membership marquee: the symbol rows run edge to edge and fade into the section colour at both
      ends instead of being cut off.
- [x] Fixes found on the way:
  - on phones the landing sections overlap the bottom of the hero while still invisible and were
    catching its taps (Discover button, scroll cue); they take taps only once the page scrolls;
  - on web a section reports its layout only when its own size changes, so the stored section
    offsets went stale; they are now chained from the section heights (the nav lands right).
- [x] Tests: catalog and filter helpers, data hook, browser (drawer, views, pagination, focus,
      summary row), filters drawer, hero button, page, `/_sitemap`, route allowlist (`discover`),
      explorer banner and loader `region`. Checked in the browser on desktop, laptop, tablet and phone.
- [ ] Design pass on the hero button, the discovery section, the drawer and `/discover` (brand team).
- [ ] Funnel events landing → discover → sign-up — **blocked on the analytics decision**.
- [ ] Let search engines index `/discover` and the profiles (meta tags / sitemap) — follow-up.
- [ ] Region and sector come from free-text profile fields: keep them consistent when publishing
      (e.g. one spelling per department; sectors written the same way in each language).

The landing lists every published project and company. What is published in the catalog is what
the public sees there, so publishing stays a team decision per profile.

| Place                       | es                                                                                    | en                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Hero button                 | Descubre                                                                              | Discover                                                              |
| Nav item                    | Dónde sumar Airs                                                                      | Where to earn Airs                                                    |
| Section / page title        | Descubre dónde sumar Airs                                                             | Discover where to earn Airs                                           |
| Search placeholder          | Busca un proyecto, una empresa o una ciudad                                           | Search a project, a company or a city                                 |
| Filters drawer              | Filtros · Tipo · Región · Categoría del proyecto · Sector de la empresa · Ordenar por | Filters · Type · Region · Project category · Company sector · Sort by |
| Drawer button               | Ver resultados ({{count}})                                                            | Show results ({{count}})                                              |
| Summary card                | Proyectos y empresas en Airs · {{count}} por descubrir                                | Projects and companies on Airs · {{count}} to discover                |
| Card link                   | Explorar todo                                                                         | Explore all                                                           |
| Explorer banner, signed out | Crea tu cuenta gratis para que tus acciones sumen Airs.                               | Create your free account so your actions earn Airs.                   |
| Banner button               | Crear mi cuenta                                                                       | Create my account                                                     |

## 5. Side findings

- [x] Landing copy no longer says "verified/verifiable" (en/es/th): rewritten in terms of positive
      impact and track record; the "AIRS-to-CO₂" tooltip now reads "Airs-to-CO₂". <!-- brand-guard-ignore -->
- [ ] Mixed English/Spanish in cards: the UI is translated, but several profiles only have Spanish
      content, so an English visitor sees Spanish summaries. Content task (translations per profile),
      overlaps testnet-review §6.
- [x] `/_sitemap` overridden by `app/_sitemap.tsx`, which redirects home.
- [ ] Thai strings added for this work were written by Claude: native review pending.
- [x] The badge detail `mobile.profile.milestoneDetails.accountInfo` no longer says "verified
      participation" (en/es/th). The "verificado" strings about confirming the email or account stay.

## Decisions

- Default taken: the Dashboard button opens the **Enterprises** tab (proposal's recommendation).
- Default taken: no bottom-dock entry for now — the v2 dock is off (`USE_V2_NAV = false`).
- Default taken: `/discover` is a new public page next to `/explore`; `/explore` keeps the in-app
  explorer (intents, proposal forms) and `/discover` is the public, search-first entry.
- Open: which product analytics tool (none today) for the funnel events in 1 and 4.
- Open: foundation entity vs. organization field (3), and who may create foundation profiles.
- Open: logo permission for 2 — a column on enterprises and projects toggled from the admin panel
  — and whether the section shows with fewer than six logos per row.
- Pending: merge release PR #337 (v1.2.46) to take 1 and 4 to production.
- Leadership (not engineering): direct contributions to foundations.

## Evidence

- Unit tests for new components/params; `route-names.test.ts` updated when the foundation route lands.
- Coverage stays ≥ 70% lines/functions/statements, ≥ 60% branches.
