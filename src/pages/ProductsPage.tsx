import { useState } from 'react';
import { useData } from '../state/DataContext';
import type { Product } from '../state/DataContext';

type Draft = { name: string; price: string; stock: string };
const empty: Draft = { name: '', price: '', stock: '' };

export function ProductsPage() {
  const { products } = useData();
  const [draft, setDraft] = useState<Draft>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function reset() {
    setDraft(empty);
    setEditingId(null);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload: Omit<Product, 'id'> = {
      name: draft.name.trim(),
      price: Number(draft.price),
      stock: Number(draft.stock),
    };
    if (!payload.name || Number.isNaN(payload.price) || Number.isNaN(payload.stock)) {
      setMessage('Please fill in all product fields.');
      return;
    }
    if (editingId) {
      products.update(editingId, payload);
      setMessage(`Product "${payload.name}" updated.`);
    } else {
      products.create(payload);
      setMessage(`Product "${payload.name}" created.`);
    }
    reset();
  }

  function onEdit(p: Product) {
    setDraft({ name: p.name, price: String(p.price), stock: String(p.stock) });
    setEditingId(p.id);
    setMessage(null);
  }

  function onDelete(p: Product) {
    products.remove(p.id);
    setMessage(`Product "${p.name}" deleted.`);
    if (editingId === p.id) reset();
  }

  return (
    <section aria-labelledby="products-heading">
      <div className="toolbar">
        <h1 id="products-heading">Products</h1>
      </div>
      {message && <div role="status" className="banner success">{message}</div>}

      <form onSubmit={onSubmit} aria-label={editingId ? 'Edit product form' : 'Create product form'} className="inline">
        <label>
          Product name
          <input
            name="name"
            placeholder="e.g. Aurora Lamp"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            required
          />
        </label>
        <label>
          Price
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            placeholder="49.00"
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            required
          />
        </label>
        <label>
          Stock
          <input
            name="stock"
            type="number"
            min="0"
            placeholder="10"
            value={draft.stock}
            onChange={(e) => setDraft({ ...draft, stock: e.target.value })}
            required
          />
        </label>
        <button type="submit" aria-label={editingId ? 'Save product' : 'Create product'}>
          {editingId ? 'Save product' : 'Create product'}
        </button>
        {editingId && (
          <button type="button" className="secondary" aria-label="Cancel edit" onClick={reset}>
            Cancel edit
          </button>
        )}
      </form>

      <table aria-label="Products table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Price</th>
            <th scope="col">Stock</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {products.items.map((p) => (
            <tr key={p.id} data-testid={`product-row-${p.id}`}>
              <td>{p.name}</td>
              <td>${p.price.toFixed(2)}</td>
              <td>{p.stock}</td>
              <td className="row-actions">
                <button type="button" aria-label={`Edit product ${p.name}`} onClick={() => onEdit(p)}>
                  Edit
                </button>
                <button type="button" className="danger" aria-label={`Delete product ${p.name}`} onClick={() => onDelete(p)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
