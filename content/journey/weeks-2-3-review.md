# Weeks 2–3 · recipe review · 11 December 2026

Internal provenance; parent screens contain direct cooking instructions and Pip's original hints. No source scans, English recipe text or reference photos are distributed. Clinical review: not performed.

## Evidence inspected

User-supplied **Solid Starts, First 100 Days (2023)**, PDF pages 26–35 and 37–49. Extracted full text locally; rendered recipe pages 29–35 and 40–49 at 1600 px. Viewed complete page pairs, including ingredients, preparation, serving, substitutions and photographs. Temporary renders remain outside the repository. This is a review of selected recipe variants for the first weeks, not a renewed audit of every catalogue age stage. Existing catalogue IDs, guides, images and review statuses are unchanged.

| Day | PDF page | Selected recipe and observed serving |
| --- | --- | --- |
| 8 | 29 | Cauliflower two ways and cooked egg: large soft floret, mashed mixture on a spoon. |
| 9 | 30 | Broccoli egg strips: fully cooked omelet strips and a large floret. |
| 10 | 31 | Mango and egg: long soft mango spears, egg mixed with mashed mango on a spoon. Pit variant omitted. |
| 11 | 32 | Broccoli omelet with corn cob segments. Kernels remain on the cob; no loose whole kernels. |
| 12 | 33 | Roasted bell pepper half and mashed cooked egg on a spoon. |
| 13 | 34 | Large cauliflower floret in chickpea hummus, without tahini/sesame. |
| 14 | 35 | Apple oatmeal, soft moist oatmeal ball, thinned smooth peanut butter. |
| 15 | 41 | Soft pepper half, cauliflower, sesame-free hummus, thinned peanut butter. |
| 16 | 42 | Cooked pear half and textured rice porridge with thinned peanut butter. |
| 17 | 43 | Cauliflower omelet strips and mashed cooked pear with peanut butter. Both egg and peanut are tracked. |
| 18 | 44 | Apple is the explicitly offered substitute for chayote. Cooked soft spears and mashed fruit with diluted peanut butter. |
| 19 | 45 | Oatmeal two ways with diluted peanut butter; cinnamon and hemp hearts optional. |
| 19, family | 46–47 | Antipasto: child's separate soft pepper, tomato wedge, mashed beans and artichoke. Adult salad is pictured separately with cheese and olives. |
| 20 | 48 | Soft pepper half, mashed cooked kidney beans, large ripe tomato wedges. Paprika optional. |
| 21 | 49 | Breakfast tacos. Cooked bell pepper is the explicitly offered substitute for nopal. Child gets soft avocado half, pepper and cooked egg on a spoon; adult gets assembled tacos. |

## Deliberate adaptations

- Quantities describe preparation, not mandatory intake. Hands and self-fed loaded spoon remain available; there is no puree-first sequence.
- Egg is fully cooked. Day 8 cooks one egg rather than a four-egg batch for the whole week. Shopping covers fresh cooking on repeat days (9 eggs in week 2); a frozen separate omelet portion may replace fresh cooking on day 11.
- No default reuse of food from several days earlier. Week 3 hummus and pear may be prepared fresh. Their ingredients are included in shopping.
- Instant oats are measured as ½ measuring cup / 120 ml dry volume. The PDF's inconsistent gram equivalent is not repeated. For other types, follow cooking instructions on the package.
- Roasting temperature is rounded from 191 °C to 190 °C; softness, not a timer alone, determines readiness. Firm/separating pepper skin is removed. All cooking times remain approximate.
- Mango pit is omitted consistently with week 1's selected variant. Chayote and nopal use the book's apple/pepper alternatives.
- Day 21's selected baby plate contains egg, soft pepper and avocado. Tortillas and lime are listed for adults only; no new unreviewed catalogue entries and no false mapping to bread/lemon. This omits the PDF's optional child tortilla/lime presentation rather than silently registering different foods.
- In the family salad, basil, mozzarella, olives and dressing are on the adult plate only. They appear in purchases but never in the child's recipe `pids`. Family lunch is optional and a separate plan/diary item.
- First peanut is diluted and mixed into a small portion of known food for a self-fed spoon, not presented as a thick spoonful. No 10-minute waiting period is presented as proof of tolerance. Planning, refusal and sensory exploration do not count as eating an allergen.
- One new common allergen per meal. Day 17 warns when both egg and peanut lack actual eaten history. Previous suspected reactions retain the existing restriction warning; the app does not clear reactions or prescribe a re-challenge.
- No universal 2–3-day waiting rule. Repeat foods are part of variety and continued exposure, not a forced observation block.
- Storage follows current NHS guidance, not the book's longer storage suggestions. Rice's shorter limit is visible outside the collapsed storage details.
- Nutrient tags describe known ingredients qualitatively, not measured intake or a claim that every portion is “high in” a nutrient. Optional hemp hearts contribute the existing iron/ALA omega-3/omega-6 labels only when selected.

## Current primary guidance checked

- [NHS: storing and reheating](https://www.nhs.uk/best-start-in-life/baby/weaning/safe-weaning/storing-and-reheating-food/): cool food promptly, refrigerate for at most 2 days; rice cool within 1 hour, refrigerate at most 24 hours; reheat once; discard child's plate leftovers.
- [NHS: food allergies](https://www.nhs.uk/baby/weaning-and-feeding/food-allergies-in-babies-and-young-children/): one at a time, appropriate preparation, individual advice for risk factors.
- [ASCIA 2026](https://allergy.org.au/hp/prevention/infant-feeding-guidelines/): one new common allergen per meal; continued feeding after introduction. The app does not infer proven tolerance from a single uneventful meal.
- [INSPQ: new foods](https://www.inspq.qc.ca/en/tiny-tot/child/feeding/foods/how-to-introduce-foods): no routine several-day gap between new foods, retained from the week 1 review.

## Data and validation

Weeks append explicitly and preserve existing plan IDs, diary entries, additions and shopping checks. Day numbers extend to 21, without changing backup version 2. Shopping is computed per week; week 1 keeps legacy keys, later weeks use `w2-` / `w3-`. Oil amounts are normalized to millilitres before aggregation. Optional family lunch has its own entry and is ordered after the primary day 19 meal.

Automated coverage includes append/migration, overlapping dates, movement across weeks, weekly shopping isolation, optional composition, family food separation, actual allergen history, existing ID integrity, and parent-screen source-label removal. Release smoke test sends day 21, optional family meal and week 3 shopping through the real cloud API using a synthetic diary, then removes only that test diary.
