import {
  Project,
  SourceFile,
  Node,
  JsxElement,
  JsxSelfClosingElement,
  JsxAttribute,
} from 'ts-morph';
import path from 'node:path';

export type LocatorStrategy =
  | { kind: 'role'; role: string; name?: string }
  | { kind: 'label'; text: string }
  | { kind: 'placeholder'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'testId'; id: string };

export type FieldIntent = {
  /** Stable key used in Page Object methods (camelCased from label/name) */
  key: string;
  /** Human-readable label as written in the JSX (preferred for getByLabel) */
  label: string;
  /** Field kind we infer from input type / element. */
  kind: 'text' | 'email' | 'password' | 'number' | 'select' | 'textarea' | 'checkbox';
  locator: LocatorStrategy;
};

export type ActionIntent = {
  /** "Sign in", "Create product", "Delete product Aurora Lamp" */
  name: string;
  /** Stable method name e.g. signIn, createProduct */
  key: string;
  /** Inferred verb: create | save | delete | edit | submit | cancel | navigate | logout | other */
  verb: 'create' | 'save' | 'delete' | 'edit' | 'submit' | 'cancel' | 'navigate' | 'logout' | 'other';
  locator: LocatorStrategy;
  /** True when the original JSX used a template literal — caller should match by prefix. */
  parametric?: boolean;
};

export type FormIntent = {
  /** Form aria-label, e.g. "Login form" or "Create product form" */
  label: string;
  fields: FieldIntent[];
  submit?: ActionIntent;
};

export type PageIntent = {
  /** Component file basename without extension, e.g. "ProductsPage" */
  componentName: string;
  /** Source file path, relative to repo root */
  sourceFile: string;
  /** Heading text — best-guess intent for the page */
  title: string;
  /** Inferred URL path: /login, /products, ... */
  route: string;
  /** Inferred resource noun (singular) for CRUD generation: product, task, user */
  resource?: string;
  forms: FormIntent[];
  actions: ActionIntent[];
  links: ActionIntent[];
  /** Arbitrary "test ids" we encountered — useful for assertions */
  testIds: string[];
  /** Tables we found, by aria-label */
  tables: string[];
};

const INPUT_TYPE_TO_ROLE: Record<string, string> = {
  text: 'textbox',
  email: 'textbox',
  password: 'textbox',
  search: 'searchbox',
  tel: 'textbox',
  url: 'textbox',
  number: 'spinbutton',
  checkbox: 'checkbox',
  radio: 'radio',
  submit: 'button',
  button: 'button',
  reset: 'button',
};

function camelCase(text: string): string {
  const pieces = text
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (pieces.length === 0) return 'field';
  return pieces
    .map((p, i) => (i === 0 ? p.toLowerCase() : p[0].toUpperCase() + p.slice(1).toLowerCase()))
    .join('');
}

function getStaticAttr(el: JsxElement | JsxSelfClosingElement, name: string): string | undefined {
  const opening = Node.isJsxElement(el) ? el.getOpeningElement() : el;
  const attr = opening.getAttribute(name);
  if (!attr || !Node.isJsxAttribute(attr)) return undefined;
  return readJsxAttributeValue(attr);
}

function isAttrTemplate(el: JsxElement | JsxSelfClosingElement, name: string): boolean {
  const opening = Node.isJsxElement(el) ? el.getOpeningElement() : el;
  const attr = opening.getAttribute(name);
  if (!attr || !Node.isJsxAttribute(attr)) return false;
  const init = attr.getInitializer();
  if (!init || !Node.isJsxExpression(init)) return false;
  const expr = init.getExpression();
  return !!expr && Node.isTemplateExpression(expr);
}

function readJsxAttributeValue(attr: JsxAttribute): string | undefined {
  const init = attr.getInitializer();
  if (!init) return ''; // boolean attribute
  if (Node.isStringLiteral(init)) return init.getLiteralValue();
  if (Node.isJsxExpression(init)) {
    const expr = init.getExpression();
    if (!expr) return undefined;
    if (Node.isStringLiteral(expr) || Node.isNoSubstitutionTemplateLiteral(expr)) {
      return expr.getLiteralValue();
    }
    if (Node.isTemplateExpression(expr)) {
      // Template literal with substitutions like `Edit product ${p.name}`.
      // Keep the static head as a "prefix" hint, with no trailing whitespace.
      const head = expr.getHead().getLiteralText().trim();
      return head; // caller treats this as a parametric name
    }
    if (Node.isConditionalExpression(expr)) {
      // Take the "false" branch as the canonical label — that's the initial render
      // (e.g. `editingId ? 'Save X' : 'Create X'` -> "Create X").
      const f = expr.getWhenFalse();
      if (Node.isStringLiteral(f) || Node.isNoSubstitutionTemplateLiteral(f)) return f.getLiteralValue();
      const t = expr.getWhenTrue();
      if (Node.isStringLiteral(t) || Node.isNoSubstitutionTemplateLiteral(t)) return t.getLiteralValue();
    }
  }
  return undefined;
}

function getJsxTextContent(el: JsxElement): string | undefined {
  const children = el.getJsxChildren();
  const parts: string[] = [];
  for (const c of children) {
    if (Node.isJsxText(c)) {
      const t = c.getText().trim();
      if (t) parts.push(t);
    } else if (Node.isJsxExpression(c)) {
      const e = c.getExpression();
      if (e && (Node.isStringLiteral(e) || Node.isNoSubstitutionTemplateLiteral(e))) {
        parts.push(e.getLiteralValue());
      } else if (e && Node.isConditionalExpression(e)) {
        const t = e.getWhenTrue();
        if (Node.isStringLiteral(t) || Node.isNoSubstitutionTemplateLiteral(t)) {
          parts.push(t.getLiteralValue());
        }
      }
    }
  }
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  return text || undefined;
}

function inferVerb(name: string): ActionIntent['verb'] {
  const n = name.toLowerCase();
  if (/(^|\s)(sign in|log in|login)(\s|$)/.test(n)) return 'submit';
  if (/(^|\s)log out(\s|$)/.test(n) || /^logout$/.test(n)) return 'logout';
  if (/^cancel/.test(n)) return 'cancel';
  if (/^create/.test(n) || /^add/.test(n) || /^new\b/.test(n)) return 'create';
  if (/^save/.test(n) || /^update/.test(n)) return 'save';
  if (/^delete/.test(n) || /^remove/.test(n)) return 'delete';
  if (/^edit/.test(n)) return 'edit';
  if (/^submit/.test(n)) return 'submit';
  return 'other';
}

function inferResourceFromComponent(componentName: string): string | undefined {
  // ProductsPage -> product, TasksPage -> task, UsersPage -> user, LoginPage -> undefined
  const m = componentName.match(/^([A-Z][a-zA-Z]+?)s?Page$/);
  if (!m) return undefined;
  const noun = m[1].toLowerCase();
  if (['login', 'dashboard', 'home', 'settings'].includes(noun)) return undefined;
  return noun.replace(/s$/, '');
}

function inferRouteFromComponent(componentName: string): string {
  if (componentName === 'LoginPage') return '/login';
  if (componentName === 'DashboardPage') return '/dashboard';
  const m = componentName.match(/^([A-Z][a-zA-Z]+)Page$/);
  if (!m) return '/';
  return '/' + m[1].toLowerCase();
}

function getTagName(el: JsxElement | JsxSelfClosingElement): string {
  if (Node.isJsxSelfClosingElement(el)) return el.getTagNameNode().getText();
  return el.getOpeningElement().getTagNameNode().getText();
}

function buildLocatorForButton(name: string | undefined, testId: string | undefined): LocatorStrategy {
  if (name) return { kind: 'role', role: 'button', name };
  if (testId) return { kind: 'testId', id: testId };
  return { kind: 'role', role: 'button' };
}

function buildLocatorForInput(
  tag: string,
  inputType: string,
  label: string | undefined,
  placeholder: string | undefined,
  ariaLabel: string | undefined,
  testId: string | undefined,
): LocatorStrategy {
  const role = roleForField(tag, inputType);
  const name = ariaLabel ?? label;
  if (role && name) return { kind: 'role', role, name };
  if (label) return { kind: 'label', text: label };
  if (ariaLabel) return { kind: 'label', text: ariaLabel };
  if (placeholder) return { kind: 'placeholder', text: placeholder };
  if (testId) return { kind: 'testId', id: testId };
  return { kind: 'role', role: role || 'textbox' };
}

function classifyFieldKind(tag: string, inputType: string): FieldIntent['kind'] {
  if (tag === 'select') return 'select';
  if (tag === 'textarea') return 'textarea';
  if (inputType === 'email') return 'email';
  if (inputType === 'password') return 'password';
  if (inputType === 'number') return 'number';
  if (inputType === 'checkbox') return 'checkbox';
  return 'text';
}

function roleForField(tag: string, inputType: string): string {
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (inputType === 'password') {
    // Password inputs do not expose a role; tests should fall back to label/placeholder.
    return '';
  }
  return INPUT_TYPE_TO_ROLE[inputType] ?? 'textbox';
}

function findEnclosingFormLabel(node: Node): string | undefined {
  let cur: Node | undefined = node.getParent();
  while (cur) {
    if (Node.isJsxElement(cur)) {
      const tag = cur.getOpeningElement().getTagNameNode().getText();
      if (tag === 'form') {
        return getStaticAttr(cur, 'aria-label') ?? 'form';
      }
    }
    cur = cur.getParent();
  }
  return undefined;
}

function findLabelTextForInput(input: JsxElement | JsxSelfClosingElement): string | undefined {
  // Walk up to enclosing <label> and collect text children.
  let cur: Node | undefined = input.getParent();
  while (cur) {
    if (Node.isJsxElement(cur)) {
      const tag = cur.getOpeningElement().getTagNameNode().getText();
      if (tag === 'label') {
        const text = getJsxTextContent(cur);
        if (text) return text;
        // also support htmlFor/id pairing — skip for sample
      }
    }
    cur = cur.getParent();
  }
  return undefined;
}

export function scanFile(sourceFile: SourceFile, repoRoot: string): PageIntent | null {
  const filePath = sourceFile.getFilePath();
  const base = path.basename(filePath).replace(/\.tsx?$/, '');
  if (!/Page$/.test(base)) return null;

  const intent: PageIntent = {
    componentName: base,
    sourceFile: path.relative(repoRoot, filePath),
    title: base.replace(/Page$/, ''),
    route: inferRouteFromComponent(base),
    resource: inferResourceFromComponent(base),
    forms: [],
    actions: [],
    links: [],
    testIds: [],
    tables: [],
  };

  // First, find the heading text for `title`.
  sourceFile.forEachDescendant((node) => {
    if (!Node.isJsxElement(node)) return;
    const tag = node.getOpeningElement().getTagNameNode().getText();
    if (/^h[1-6]$/.test(tag) && intent.title === base.replace(/Page$/, '')) {
      const t = getJsxTextContent(node);
      if (t) intent.title = t;
    }
    if (tag === 'table') {
      const label = getStaticAttr(node, 'aria-label');
      if (label) intent.tables.push(label);
    }
  });

  // Walk JSX for forms, then global buttons, links, inputs.
  sourceFile.forEachDescendant((node) => {
    // Capture data-testid anywhere
    if (Node.isJsxElement(node) || Node.isJsxSelfClosingElement(node)) {
      const tid = getStaticAttr(node, 'data-testid');
      if (tid && !intent.testIds.includes(tid)) intent.testIds.push(tid);
    }

    // Forms
    if (Node.isJsxElement(node)) {
      const tag = node.getOpeningElement().getTagNameNode().getText();
      if (tag === 'form') {
        intent.forms.push(extractForm(node));
      }
    }

    // Top-level buttons and links — only collect ones NOT inside a <form> (form submits handled above).
    if (Node.isJsxElement(node) || Node.isJsxSelfClosingElement(node)) {
      const tag = getTagName(node);
      const inForm = !!findEnclosingFormLabel(node);
      if (tag === 'button' && !inForm) {
        const action = extractButton(node);
        if (action) intent.actions.push(action);
      }
      if (tag === 'a' || tag === 'NavLink') {
        const link = extractLink(node);
        if (link) intent.links.push(link);
      }
    }
  });

  // Deduplicate actions & links by `key`
  intent.actions = dedupeBy(intent.actions, (a) => a.key);
  intent.links = dedupeBy(intent.links, (a) => a.key);
  return intent;
}

function dedupeBy<T>(arr: T[], by: (t: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of arr) {
    const k = by(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function extractForm(form: JsxElement): FormIntent {
  const label = getStaticAttr(form, 'aria-label') ?? 'form';
  const fields: FieldIntent[] = [];
  let submit: ActionIntent | undefined;

  form.forEachDescendant((child) => {
    if (Node.isJsxElement(child) || Node.isJsxSelfClosingElement(child)) {
      const tag = getTagName(child);
      if (tag === 'input' || tag === 'select' || tag === 'textarea') {
        const inputType = getStaticAttr(child, 'type') ?? 'text';
        const name = getStaticAttr(child, 'name');
        const placeholder = getStaticAttr(child, 'placeholder');
        const ariaLabel = getStaticAttr(child, 'aria-label');
        const testId = getStaticAttr(child, 'data-testid');
        const labelText = findLabelTextForInput(child as JsxElement | JsxSelfClosingElement) ?? ariaLabel ?? name ?? placeholder;
        if (inputType === 'hidden') return;
        const finalLabel = labelText ?? name ?? 'field';
        fields.push({
          key: camelCase(finalLabel),
          label: finalLabel,
          kind: classifyFieldKind(tag, inputType),
          locator: buildLocatorForInput(tag, inputType, labelText, placeholder, ariaLabel, testId),
        });
      }
      if (tag === 'button') {
        const type = getStaticAttr(child, 'type') ?? 'submit';
        if (type === 'submit') {
          const action = extractButton(child);
          if (action) submit = action;
        }
      }
    }
  });

  return { label, fields, submit };
}

function extractButton(el: JsxElement | JsxSelfClosingElement): ActionIntent | null {
  const ariaLabel = getStaticAttr(el, 'aria-label');
  const ariaIsTemplate = isAttrTemplate(el, 'aria-label');
  const testId = getStaticAttr(el, 'data-testid');
  const text = Node.isJsxElement(el) ? getJsxTextContent(el) : undefined;
  const name = ariaLabel ?? text;
  if (!name && !testId) return null;
  const finalName = name ?? `button ${testId}`;
  return {
    name: finalName,
    key: camelCase(finalName),
    verb: inferVerb(finalName),
    locator: buildLocatorForButton(name, testId),
    parametric: ariaIsTemplate || undefined,
  };
}

function extractLink(el: JsxElement | JsxSelfClosingElement): ActionIntent | null {
  const ariaLabel = getStaticAttr(el, 'aria-label');
  const text = Node.isJsxElement(el) ? getJsxTextContent(el) : undefined;
  const name = ariaLabel ?? text;
  if (!name) return null;
  return {
    name,
    key: camelCase('go to ' + name),
    verb: 'navigate',
    locator: { kind: 'role', role: 'link', name },
  };
}

export function scanProject(repoRoot: string): PageIntent[] {
  const project = new Project({
    tsConfigFilePath: path.join(repoRoot, 'tsconfig.app.json'),
    skipAddingFilesFromTsConfig: false,
  });
  const intents: PageIntent[] = [];
  for (const sf of project.getSourceFiles()) {
    if (!sf.getFilePath().endsWith('.tsx')) continue;
    const intent = scanFile(sf, repoRoot);
    if (intent) intents.push(intent);
  }
  intents.sort((a, b) => a.componentName.localeCompare(b.componentName));
  return intents;
}
