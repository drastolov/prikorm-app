# Interface refresh · 17 December 2026

Implemented from the owner's `design/prikorm-v1` package, using existing diary data and stable food IDs.

- Five navigation destinations: Today, Diary, Products, Recipes, More. The planner lives in Diary / Plan; links from the dashboard, repeat groups and plan saves converge there.
- Dashboard: two progress counters, today's proposal, quick entry, nearest saved plan, two latest entries, repeat groups and shopping.
- Product details: Serving / History tabs, existing age-specific content and image geometry, full-image view, explicit log/plan actions.
- Profile: name and birth date, locally compressed JPEG photo (maximum 180,000 characters), emoji alternative, immediate persistent berry / forest / blackberry / tiffany themes. Photo travels with the existing diary backup and authenticated cloud state.
- More groups library, reminders, data, family and report. Catalogue filters and recipe file actions use small panels. Public pages share typography, component sizes and the selected theme without reading diary data.
- A separate discard dialog retains the original form DOM. Close, Escape, Telegram Back and in-app navigation request confirmation when there are edits; save completes without a redundant warning.
- New-food history uses the first actual eaten date. Unknown first dates and refused/explored/future offers do not inflate the weekly counter. Allergen groups count distinct eaten days, retain observations in history, offer only known available products and link to an existing planned repeat rather than duplicating it.

## Validation

100 automated tests passed, including photo validation/migration, old backups, theme fallback, unique repeat days, unknown dates, blocked groups and existing repeat plans. The production gate additionally writes and reads a synthetic diary containing the photo and tiffany theme through the authenticated cloud API, checks revision conflicts, and deletes the synthetic state.

Local browser checks on a synthetic profile covered: immediate theme change and reload; profile edit/discard/stay/save; image upload and compression; selected-date plan save; diary entry with note and progress recalculation; group → known food → date → saved repeat; product history and full image; catalogue filters; More and the family-unavailable state; public homepage and article navigation. Dashboard widths 320, 360, 390, 430, 768, and 1440 showed no document overflow. Product detail uses the full 390 px viewport. Public homepage was inspected at 320 and 1440.

The 75 design records map to shared components and existing states, not 75 separately tested implementations. No claim of new clinical verification or testing on a physical phone. Catalogue recommendations, original photographs, route content and publication approval rules remain the existing reviewed versions. Physical iPhone / Telegram keyboard and swipe behavior still merits a real-device check.

## Follow-up: Telegram entry and iPhone-sized layouts

The live `/app` endpoint served the new `20261217-design` interface with revalidation headers; `/` was the separate public landing page. This did not establish that the user's phone had stale cached files. The existing global bot menu still linked to `/`.

The bot entry and public diary links now use `/app?ui=20261217-mobile`; production verifies the exact saved Telegram menu through the Bot API. The update changes only the app-entry button, not chat messages. HTML entry pages use `no-store`, and CSS explicitly revalidates.

Two layout defects were reproduced and fixed: sticky save buttons could extend 8 px under the modeled keyboard, and Pip overlapped the Open link at 320 px. The save button now stays within the visible panel; the small-screen mascot is narrower.

Browser checks: live 375 × 812 and 320 × 568; local Telegram model 390 × 700, 390 × 844 with top safe area 44 + content inset 56 and bottom 34, 320 × 568, and 740 × 390 with 44 px side insets. Checked profile, diary and plan forms with a modeled keyboard. Profile save bottom 492 within a 504 px visible viewport; plan save bottom 348 within 360 px. Horizontal document width matched viewport width in checked sizes. The srcdoc model has a known History API base-URL limitation on route changes; that fixture-only error was not represented as a live Telegram result.

Physical iPhone and the native Telegram client were not accessible. Native computer control reported missing permissions. These checks are browser/model evidence, not a physical-device certification. Production bot configuration and authenticated cloud checks are verified separately during release.
