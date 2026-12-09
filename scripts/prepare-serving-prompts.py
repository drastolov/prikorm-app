import json,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1]
ids=sys.argv[1:]
# A style reference cannot establish a serving method. Require a separately
# inspected food reference and an explicit choice of source-supported forms.
guides={pid:json.loads((R/'content/serving/guides'/f'{pid}.json').read_text()) for pid in ids}
errors=[]
for pid,g in guides.items():
 review=g.get('visualReferenceReview',{})
 has_visual=review.get('imageUrls') or any(v.get('pageUrl') and v.get('caption') and v.get('observedFrames') for v in review.get('videos',[]))
 if review.get('status')!='approved-for-generation' or not review.get('pageUrl') or not has_visual or not review.get('viewedAt'):
  errors.append(f'{pid}: first inspect the actual serving reference image and its age-specific text; visualReferenceReview is incomplete')
 for s in g['stages']:
  if not s.get('referenceServingForms') or not s.get('selectedImageForms') or not set(s['selectedImageForms']).issubset(s['referenceServingForms']):
   errors.append(f'{pid}/{s["id"]}: document source-supported serving forms and the forms selected for the image')
if errors:
 raise SystemExit('Generation preparation stopped:\n'+'\n'.join(errors))
base='Use case: photorealistic-natural. Production baby-food serving reference. Use the attached photo only as STYLE, HAND and CAMERA reference, not as the food subject. Warm matte ivory tabletop #F4F0E8, diffuse upper-left daylight, natural colors. Strict 90-degree overhead. Every panel has the SAME adult LEFT hand palm up in its left half, wrist entering from bottom, FIVE normal fingers, short unpolished nails, no jewelry. Food in right half on same plane, never on palm. Identical hand size and camera distance in every panel. Absolutely NO text, numbers, age labels, rulers, logos or watermarks. No ingredients or objects beyond the specifications. All food must match the specified cooked/raw preparation, cuts and removed parts. Do not enlarge small pieces to fill space: one fingertip-size piece is about ONE adjacent fingertip wide; three-finger width is about THREE finger widths, substantially narrower than the palm. Never substitute round coins, balls, whole berries, nuts or thick raw chunks for specified flat cut or mashed forms. Any requested bowl is small shallow matte ivory; any requested utensil has muted sage handle and stainless steel, child sized. '
res=[]
for pid in ids:
 g=guides[pid]; n=len(g['stages']); cols=n if n<=3 else 2 if n==4 else 3;rows=(n+cols-1)//cols
 layout=('EDIT THE ATTACHED THREE-PANEL REFERENCE. Preserve its exact LANDSCAPE 2:1 aspect ratio, 1774 by 887 pixels, THREE side-by-side panels. Replace ONLY the FOOD and any specifically requested utensil/bowl. Preserve the exact hand pixels, hand scale, hand locations, wrist framing and background. NO portrait canvas, NO stacked panels, NO long forearms or extra empty margins. Each hand fills the same vertical area as the reference. ' if n==3 else ('Create a PORTRAIT sheet 1182 pixels wide by 1774 pixels tall, exactly TWO columns by TWO rows, four equally sized portrait cells, each with hand and food like one cell of reference; wrists end at each cell bottom, no long forearms or empty margins. ' if n==4 else ('Create a LANDSCAPE sheet 1182 pixels wide by 887 pixels tall, exactly TWO side-by-side cells, hand scale and wrist framing like reference. ' if n==2 else 'Create a SQUARE sheet with THREE columns by TWO rows. Six equally sized portrait cells, no extra margins; hand fills its cell like reference. ')))
 prompt=layout+base+f'PRODUCT: {g["productName"]}. EXACTLY {n} food panels, grid of {cols} columns and {rows} rows. Each cell portrait 2:3, equal size, fill the entire canvas with grid. Panel order left-to-right, then top-to-bottom. '+('Any unused last cell must be empty ivory with no hand or food. ' if cols*rows>n else '')+' '.join(f'PANEL {i+1}: {s["imageSpec"]}' for i,s in enumerate(g['stages']))
 (R/'content/serving/prompts'/f'{pid}.txt').write_text(prompt+'\n')
 res.append(dict(id=pid,prompt=prompt,columns=cols,rows=rows))
print(json.dumps(res,ensure_ascii=False))
