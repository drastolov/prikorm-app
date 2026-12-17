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
