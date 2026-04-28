/**
 * Tiny helpers for deterministic test-data generation.
 * Keeps generated tests stable while still exercising create/update/delete flows.
 */

let counter = 0;
function uid(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}`;
}

export const fixtures = {
  product(overrides: Partial<{ name: string; price: string; stock: string }> = {}) {
    const id = uid();
    return {
      name: overrides.name ?? `Test Product ${id}`,
      price: overrides.price ?? '19.99',
      stock: overrides.stock ?? '5',
    };
  },
  task(overrides: Partial<{ title: string; assignee: string }> = {}) {
    const id = uid();
    return {
      title: overrides.title ?? `Test Task ${id}`,
      assignee: overrides.assignee ?? 'tester@acme.test',
    };
  },
  user(overrides: Partial<{ email: string }> = {}) {
    const id = uid();
    return {
      email: overrides.email ?? `gen-${id}@acme.test`,
    };
  },
};
