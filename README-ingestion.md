# Meal planner recipe ingestion — v4.5.16

This is an additive upgrade to **v4.5.15**, not a replacement repository. Extract the ZIP into the existing local meal-plan checkout, preserving paths. Install v4.5.15 first if you have not already done so. Commit the upgrade together after inspecting it. Your Supabase project, authentication, saved selections and personal edits are not modified. No database migration is required. This upgrade does not add any live recipes or change existing recipe/pricing records.

## First run on macOS

From the local repository folder (Terminal):

```bash
python3 --version  # Python 3.10+ recommended
node --version     # Node 20+ recommended
python3 tools/build_browser_bundle.py --check
```

The core importer uses Python's standard library and Node. If you want additional site parsers and thumbnail processing, create a virtual environment **outside the repository**:

```bash
python3 -m venv ~/.venvs/meal-planner-import
source ~/.venvs/meal-planner-import/bin/activate
python -m pip install -r tools/ingestion/requirements-optional.txt
```

The optional parser calls `recipe_scrapers.scrape_html(html, org_url=url)` on already retrieved HTML, following the library's documented interface: https://docs.recipe-scrapers.com/getting-started/examples/. Install only if needed. The optional packages and real publisher network requests were not exercised in the build environment. Core import, publication and pricing were tested against local fixtures.

## Routine workflow

1. Copy `tools/ingestion/import_queue.example.csv` to an ordinary **private** folder, for example `~/Documents/recipe-import/urls.csv`. Put one public recipe URL per row in `url`. `override_tags` is optional (separate multiple tags with semicolons); `local_json` is optional. A plain text file with one URL per line also works. Only use sources you are permitted to retrieve and reuse. Do not include private or authenticated URLs.
2. Run the importer:

   ```bash
   python3 tools/ingestion/pipeline.py import ~/Documents/recipe-import/urls.csv
   python3 tools/ingestion/pipeline.py review
   ```

   The private staging directory is printed. By default it is `~/.meal-planner-ingestion/<repository-hash>`. You may choose an explicit folder with `--stage /absolute/private/path` **before** the command, and use the same argument for every step. Never upload this directory. It contains private raw source material, drafts, reviewer notes and reports. Acquisition uses bounded HTTP requests, public URL checks, robots rules, a per-host delay, and no login or bot-protection bypass. A redirect to a different origin is intentionally stopped; submit the final public URL instead. Robots permission is not a license to copy a work.
3. Open `recipes-review.csv` and `review.csv` to inspect extracted yields and ingredient rows. These CSVs are review reports; edit the authoritative **draft JSON** in `drafts/`, not the CSV. Source text, ranges, original unit, components, likely food matches and flags are preserved in drafts. A matching name is a suggestion subject to review, not proof of equivalence. Check quantity state (dry/cooked, bone-in/boneless), alternatives, metric vs US volume, optional ingredients, and nutrition basis. Unresolved Food IDs must be selected or added before publication. Never publish a missing yield by assuming four servings. Supply your own concise method summary in `recipe.instructions` or choose a source-only link. Do not republish full publisher instructions or photographs without permission.
4. Review proposed additions in the stage's `catalog-additions.json`. The published catalog is authoritative, so previously priced ingredients are reused automatically. Add only genuinely new identities, approved aliases and justified pricing/conversion records. Once reviewed, mark `approved: true` and provide a nonempty `reviewNote` in a draft. Alternatively, after inspecting and editing its fields, use:

   ```bash
   python3 tools/ingestion/pipeline.py approve D-<actual-id> --note "Checked source, ingredients, yield and method"
   # If the method is intentionally link-only, add --link-only.
   ```

   Use actual draft IDs from the report, not the illustrative placeholder. Approval is always explicit; the pipeline never automatically approves a recipe.
5. Validate and create a release archive:

   ```bash
   python3 tools/ingestion/pipeline.py validate
   python3 tools/ingestion/pipeline.py publish --out ~/Desktop/recipe-catalog-update.zip
   ```

   Validation constructs an isolated candidate catalog, checks original records, rebuilds the actual browser scripts, checks JavaScript syntax, and evaluates shopping amounts and prices using the app's **actual** shopping engine for each new recipe and each configured store/ZIP context. It checks that existing recipe shopping amounts and override keys do not change. `validation-report.json` lists the allocated IDs, pricing gaps and estimated coverage. Review the report before publishing. The publication ZIP contains only changed deployable files, no drafts or raw pages. It does **not** modify your checkout or push to GitHub. Unzip it into your checkout, inspect the changes, commit all files in the same commit, and deploy. `validate` and `publish` must be rerun if the baseline checkout changes. Do not deploy concurrent batch ZIPs from the same baseline; IDs would collide. Use a new private stage for a subsequent import batch after the previous release has been merged.

## What each file does

- `data/recipes.json`: canonical recipe, ingredient and food catalog. `R...`, `I...`, `F...` IDs are stable. Additions allocate recipe/ingredient IDs only at publication; existing IDs are never renumbered. The two legacy incomplete recipes remain unchanged.
- `data/food_aliases.json`: normalized aliases to culinary Food IDs. The importer matches exact names, approved aliases and simple singular/plural variants. Similarity results are only proposals.
- `data/purchase_items.json` and `data/purchase_rules.json`: names, shopping-key modes, substitutions, yield factors and shopping-only unit/unspecified estimates. The existing two-category chicken policy remains intact. Keep chicken stock/broth separate. New chicken meat IDs need reviewed mapping and yield rules. Changing a pre-existing food's purchasing identity requires a separate explicit override migration; this importer will refuse such a change. Nutrition and recipe-specific measurements do not use purchasing substitution factors.
- `data/recipe_components.json`: ingredient ID to display component, migrated from the previous hardcoded ranges. Imported ingredients also carry a `component` field.
- `data/food_conversions.json`: reviewed exact or estimated conversion factors. The CSV is a legacy export/input; do not overwrite the authoritative JSON via the old update script. New conversions require a basis and a positive factor. No cross-food density is inferred.
- `data/prices.json`: append-only price observations and existing package estimates. New foods use the same pricing engine. Price lookup is not a live inventory API. A missing price must have a documented, defensible exception to publish.
- `data/food_nutrients.json`: approved food nutrient profiles (starts empty, intentionally). This avoids silently treating legacy composite estimates as verified profiles. Publisher nutrition is used only with clear serving basis and approximate energy agreement. If there is no publisher nutrition, the estimator can calculate batch totals from complete reviewed per-100-g profiles, quantity-to-gram conversions and edible fractions. No partial or fabricated total is produced when required evidence is missing. Existing recipe-specific nutrition audits are retained unchanged.
- `data/recipe_reuse.json`: explicit reusable component descriptors produced/consumed per recipe (starts empty; existing graph remains). `review` proposes edges when reviewed descriptors match. It does not assume ingredients are interchangeable merely because names match. Approve compatible flavor, preparation, storage and yield before adding edges. The existing graph is preserved; new edges may require graph layout recalculation, never a cycle.
- `tools/build_browser_bundle.py`: rebuilds `js/catalog-policy.js`, `js/app.js`, `js/meal-planner-data.js`, `js/offline-data.js` and the embedded app/style in `index.html`. The two data bundles contain identical data; the HTML references a content-hashed bundle URL. Both JSON exports and browser bundle must be committed together. Existing metadata and QR behavior are retained. `--check` detects stale outputs. Old Excel converter refuses to replace the live JSON catalog; export to a separate `--out` directory instead.

## Reviewing new identities and enrichment

`catalog-additions.json` has empty sections for each type of addition. The following are **illustrative structures**, not new catalog values. Use only verified values, references and unique IDs. `review` prints the next available Food ID.

```json
{
  "newFoods": [{"id":"F0301","name":"example new ingredient","category":"misc"}],
  "aliases": {"reviewed alternative name":"F0301"},
  "purchaseRules": {"F0301":{"id":"F0001","note":"Reviewer confirmed purchasing equivalence"}},
  "conversions": [],
  "prices": [],
  "priceProxies": [],
  "nutrients": {},
  "reuse": {},
  "edges": [],
  "thumbnails": {}
}
```

Only use a purchasing rule like the example when the ingredients genuinely share a suitable retail product. A new food automatically gets a default purchasing item with the same ID; new rule targets may be existing purchase IDs. Additive updates are checked for conflicts. `purchaseCountGrams`, `purchaseUnitGrams` and `unspecifiedPurchaseGrams` are existing shopping-only assumption registries. The installer preserves them exactly; use sourced, reviewed estimates if extending them. Do not edit an existing key through this append-only workflow.

**Pricing:** to add an observation, use the existing `prices.json` fields: `foodId`, `zip`, `storeId`, `chain`, `quantity`, `unit`, `price`, `checkedAt` (ISO date), `source` (product reference and URL), and `priceEstimated` if estimated. If an existing product is a suitable price proxy, explicitly add a `priceProxies` record containing `foodId` (target purchase ID), `fromFoodId` (archived comparable purchase ID), `priceFactor` (positive multiplier for comparable package), and `reason`. The tool copies only missing store contexts, preserves the reference date/package, marks the observation estimated, and includes provenance. It does not invent a new retail observation or assume the proxy is sold locally. Use the validation report to identify uncovered units/stores. If there is truly no defensible estimate, the draft can contain `allowUnpricedReason` explaining the exception. Existing prices are not removed or changed.

**Nutrition:** a reviewed `nutrients` record keyed by original Food ID needs `basis: "per100g"`, numeric `proteinG`, `carbsG`, `fatG`, `calories`, `sourceUrl` (e.g. a specific USDA FoodData Central entry), `edibleFraction` (>0 and <=1), and `stateNote` explaining how that profile and edible fraction match the ingredient as measured. Use `https://fdc.nal.usda.gov/` to locate specific nutrient records. The calculation uses original ingredient quantities and conversion graph. Ranges, unmeasured required foods, missing profiles or inconsistent energy prevent calculation. Optional ingredients are excluded; cooking losses and discarded fats are not corrected automatically.

**Meal Tree:** set `produces` and `consumes` to reviewed strings such as `"cooked | shredded | neutral roasted chicken"` in a draft or add descriptors for existing recipe IDs under `reuse`. The review command writes `edge-proposals.json`; copy an explicitly approved proposal to `edges`, revise its `adaptation`, and set `approved: true`. `parent`/`daughter` may be draft IDs or existing recipe IDs. Use `confidence` of `direct`, `strong` or `conditional`. To offer preparation transfers, provide `transferIngredientIds` for exact existing daughter ingredient IDs or `transferDraftRows` for 1-based ingredient row numbers in a new daughter draft. Without those reviewed IDs, a new edge is a connection only. Shopping totals are never reduced automatically by a proposed transfer.

**Images:** do not automatically mirror publisher images. If you have a licensed or own photograph, put a JPEG inside the private stage and add a `thumbnails` entry keyed by draft ID, with `file` (relative path) and `rights` (license/source/attribution). Pillow crops it to 512×512 and emits `images/Rxxx.jpg`. Otherwise the new recipe uses a neutral placeholder. Existing images are unaffected.

## Limits and tests

The core supports structured Recipe JSON-LD from many publishers, including nested `@graph` entries; optional site-specific parser fallback is provided. Pages with multiple distinct recipes require a reviewer-supplied single Recipe JSON object. The system cannot fetch restricted sites, interpret all natural-language ingredients, verify retail inventory or autonomously discover new nutrient profiles. The optional `local_json` field accepts a permitted saved single Recipe JSON object or HTML document, relative to the input queue. It is useful for offline/manual or AI-assisted preparation, which remains subject to the same checks. External AI and live store/USDA APIs are deliberately not required or connected; those are future optional enrichment adapters. The CLI is for trusted local use, not a public URL-fetching server. The user retains responsibility for source permissions and review.

Tests from the existing local release can be run with:

```bash
node --test tests/*.test.js tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_ingestion.py'
python3 tools/build_browser_bundle.py --check
```

The prior tree-draft test expected a single preparation-transfer record; v4.5.12+ stores a separate tree-edge marker as well. The updated test checks both independently. Legacy exact catalog count tests now permit additions while still checking minimum legacy coverage. This is a test correction, not a change to saved selection behavior.
