import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type Product = { id: string; name: string; price: number; stock: number };
export type Task = { id: string; title: string; status: 'todo' | 'doing' | 'done'; assignee: string };
export type ManagedUser = { id: string; email: string; role: 'admin' | 'editor' | 'viewer' };

type Crud<T> = {
  items: T[];
  create: (input: Omit<T, 'id'>) => T;
  update: (id: string, patch: Partial<Omit<T, 'id'>>) => void;
  remove: (id: string) => void;
};

type DataState = {
  products: Crud<Product>;
  tasks: Crud<Task>;
  users: Crud<ManagedUser>;
};

const DataContext = createContext<DataState | undefined>(undefined);

const initialProducts: Product[] = [
  { id: 'p1', name: 'Aurora Lamp', price: 49, stock: 12 },
  { id: 'p2', name: 'Nimbus Speaker', price: 129, stock: 4 },
];
const initialTasks: Task[] = [
  { id: 't1', title: 'Draft the launch plan', status: 'doing', assignee: 'alice@acme.test' },
  { id: 't2', title: 'Review marketing copy', status: 'todo', assignee: 'bob@acme.test' },
];
const initialUsers: ManagedUser[] = [
  { id: 'u1', email: 'alice@acme.test', role: 'admin' },
  { id: 'u2', email: 'bob@acme.test', role: 'editor' },
];

function useCrud<T extends { id: string }>(seed: T[], prefix: string): Crud<T> {
  const [items, setItems] = useState<T[]>(seed);
  const create = useCallback((input: Omit<T, 'id'>) => {
    const next = { ...input, id: `${prefix}${Date.now()}-${Math.floor(Math.random() * 1000)}` } as T;
    setItems((cur) => [...cur, next]);
    return next;
  }, [prefix]);
  const update = useCallback((id: string, patch: Partial<Omit<T, 'id'>>) => {
    setItems((cur) => cur.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);
  const remove = useCallback((id: string) => {
    setItems((cur) => cur.filter((it) => it.id !== id));
  }, []);
  return { items, create, update, remove };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const products = useCrud<Product>(initialProducts, 'p');
  const tasks = useCrud<Task>(initialTasks, 't');
  const users = useCrud<ManagedUser>(initialUsers, 'u');
  const value = useMemo(() => ({ products, tasks, users }), [products, tasks, users]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
