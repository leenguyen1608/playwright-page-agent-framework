# Playwright Page-Agent Framework

A working blueprint for **statically scanning a TypeScript + React codebase and generating
Playwright page objects and CRUD test cases** from the components themselves. Inspired
conceptually by [`alibaba/page-agent`](https://github.com/alibaba/page-agent), but reframed
around Playwright's accessibility-first locator API.

The repository ships with:

- A small but realistic **sample React 18 + TypeScript app** with login, a dashboard, and
  three CRUD surfaces (Products, Tasks, Users).
- An **AST-based scanner** built on [`ts-morph`](https://ts-morph.com) that walks JSX,
  identifies page intents (heading, route, resource), forms, fields, and CRUD action
  buttons, and chooses **`getByRole`** locators wherever possible — falling back to
  `getByLabel` → `getByPlaceholder` → `getByText` → `getByTestId`.
- A **template-driven generator** that emits one Page Object per `*Page.tsx` component into
  `pages/generated/`, plus matching CRUD test specs into `tests/generated/`.
- A complete **Playwright runner** with a reusable `authedPage` fixture, a
  hand-written smoke test that lives alongside the generated tests, and a
  build-and-preview `webServer` so `npm run e2e` is one command.

> **Mental model.** The scanner reads the same JSX a human reads and asks: *what would a
> Playwright Codegen recording of this page look like?* It then writes a Page Object that
> exposes those interactions as methods, and a test that exercises the obvious user flows
> (sign in, create / edit / delete a resource).

---

## Quick start

```bash
# 1. Install dependencies
npm install
npm run e2e:install         # downloads chromium for Playwright

# 2. Generate page objects + tests from the React source
npm run generate

# 3. Build the app and run the full suite
npm run e2e
```

`npm run e2e` builds the app, starts `vite preview` on port 4173, and runs every spec under
`tests/`. The hand-written `tests/smoke.spec.ts` and the auto-generated specs in
`tests/generated/` run side by side.

To iterate on the React app interactively, use:

```bash
npm run dev                 # vite dev server on http://localhost:5173
```

---

## Repository layout

```
src/                        # React app
  pages/                    # *Page.tsx components — these are what the scanner reads
  state/                    # Auth + in-memory data context
scripts/
  generate.ts               # entry point — `npm run generate`
  scanner.ts                # ts-morph based JSX → PageIntent extractor
  templates.ts              # PageIntent → Page Object / Spec rendering
pages/
  index.ts                  # re-exports for convenient imports
  generated/                # AUTO-GENERATED Page Objects (do not edit)
    INTENTS.md              # human-readable report of everything the scanner found
tests/
  smoke.spec.ts             # hand-written tests that show the “normal” pattern
  generated/                # AUTO-GENERATED specs (do not edit)
fixtures/
  auth.fixture.ts           # `authedPage` + `credentials` Playwright fixture
utils/
  data.ts                   # deterministic test-data factories
playwright.config.ts        # baseURL, webServer, reporter
vite.config.ts              # vite + react plugin
```

Anything under `pages/generated/` or `tests/generated/` is overwritten on every
`npm run generate`. Treat them as build output and re-run the generator after editing
any `*Page.tsx` component.

---

## How the scanner works

The scanner only cares about top-level page components — files matching
`src/**/*Page.tsx`. For each component it walks the JSX once and asks four questions:

| Question                                 | What it produces                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| What's the user-visible page title?      | The first `<h1>`–`<h6>`'s text content (`Sign in`, `Products`, …).               |
| What route does this page live at?       | Inferred from the component name (`ProductsPage` → `/products`).                 |
| What forms / fields exist?               | Every `<form aria-label=…>` plus its `<input>`, `<select>`, `<textarea>`.        |
| What stand-alone actions / links exist?  | `<button aria-label=…>` and `<a>` / `<NavLink>` *outside* a form.                |

For every interactive element the scanner picks the **most accessible locator**, in this
order of preference:

1. `getByRole(role, { name })` — when the element has an accessible name (label, aria-label,
   or text content) and a meaningful role. Always tried first.
2. `getByLabel(text)` — when an associated `<label>` text exists but role-based selection
   can't be guaranteed (e.g. `<input type="password">` doesn't expose a `textbox` role).
3. `getByPlaceholder(text)` — fallback for inputs without labels.
4. `getByText(text)` — for text-only matches.
5. `getByTestId(id)` — when nothing else is available; we honour `data-testid`.

Conditional `aria-label`s such as `editingId ? 'Save product' : 'Create product'` are
resolved to the **default branch** (`'Create product'`), so the generated Page Object
matches what users see on first render. Template-literal labels like
`` `Edit product ${p.name}` `` are detected and surface as parametric methods:
`po.editProductFor('Aurora Lamp')`.

After scanning, the generator produces a **Page intent report** at
`pages/generated/INTENTS.md` — a great place to start when reviewing what the scanner
inferred.

---

## How the generator picks tests

The generator emits a base smoke test for every page (`renders heading "X"`). When it
detects a `Create <resource> form`, it adds a **CRUD trio**:

- `creates a new <resource>` — fills the create form, submits, asserts the success banner
  and that the table row for the new resource is visible.
- `edits an existing <resource>` — creates one, clicks the parametric `Edit <resource> X`
  button, edits the primary field, clicks `Save <resource>`, asserts the banner.
- `deletes an existing <resource>` — creates one, clicks the parametric
  `Delete <resource> X` button, asserts the banner.

For the login page it instead generates the standard auth flow: render, reject invalid
credentials, accept valid credentials and land on `/dashboard`.

Every generated test imports the matching generated Page Object, which means you can edit
the Page Object's hand-rolled methods later without rewriting the tests, and vice versa.

---

## Writing your own tests on top of the generated objects

Generated Page Objects are normal TypeScript classes. Re-export them through `pages/index.ts`
or import them directly:

```ts
import { test } from '../fixtures/auth.fixture';
import { expect } from '@playwright/test';
import { ProductsPageObject } from '../pages/generated/ProductsPage.page';
import { fixtures } from '../utils/data';

test('orders matter on the products table', async ({ authedPage }) => {
  const po = new ProductsPageObject(authedPage);
  await po.goto();
  const product = fixtures.product();
  await po.createProductForm_fillAndSubmit(product);
  await expect(po.productsTable_rowFor(product.name)).toBeVisible();
});
```

The `authedPage` fixture (in `fixtures/auth.fixture.ts`) signs in with seeded credentials
before each test. Override them per test with `test.use({ credentials: { email, password } })`.

---

## Available scripts

| Script                | Purpose                                                                 |
| --------------------- | ----------------------------------------------------------------------- |
| `npm run dev`         | Start the React dev server (Vite) at <http://localhost:5173>.           |
| `npm run build`       | Type-check the app and produce a production bundle in `dist/`.          |
| `npm run preview`     | Serve the production bundle from `dist/` at <http://localhost:4173>.    |
| `npm run lint`        | ESLint on `.ts` / `.tsx` (excludes generated output).                   |
| `npm run typecheck`   | `tsc -b --noEmit` across both `tsconfig.app.json` and `tsconfig.node.json`. |
| `npm run generate`    | Scan `src/pages/*.tsx` and (re)write `pages/generated/` + `tests/generated/`. |
| `npm run e2e`         | Run all Playwright tests (auto-builds + auto-serves the app).           |
| `npm run e2e:ui`      | Open Playwright's interactive UI runner.                                |
| `npm run e2e:install` | Install the Chromium browser used by the test runner.                   |

---

## Sample app credentials

The seeded login expects:

- **Email:** anything with an `@`
- **Password:** `password123`

Any other password produces an `Invalid email or password` alert — used by the generated
login spec to assert the failure path.

---

## Extending the framework

- **Add a new CRUD page** — drop a new `src/pages/FooPage.tsx` that follows the convention
  of the existing pages (heading, `aria-label`-ed `<form>`, labelled inputs, parametric
  edit/delete buttons). Re-run `npm run generate` and a Page Object plus four tests will
  appear automatically.
- **Refine the scanner** — edit `scripts/scanner.ts`. It returns a strongly-typed
  `PageIntent[]` that the templates consume; new intent fields propagate naturally.
- **Add bespoke locators or methods** — write them as a regular Page Object next to the
  generated ones (e.g. `pages/ProductsPage.handwritten.ts`) and re-export from
  `pages/index.ts`.

The generated files always carry an `AUTO-GENERATED by scripts/generate.ts` banner — if
you need to hand-tweak something, copy it out of `generated/` first.

---

## License

MIT — see [LICENSE](./LICENSE).
