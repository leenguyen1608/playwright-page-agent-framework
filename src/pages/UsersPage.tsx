import { useState } from 'react';
import { useData } from '../state/DataContext';
import type { ManagedUser } from '../state/DataContext';

type Draft = { email: string; role: ManagedUser['role'] };
const empty: Draft = { email: '', role: 'viewer' };

export function UsersPage() {
  const { users } = useData();
  const [draft, setDraft] = useState<Draft>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function reset() {
    setDraft(empty);
    setEditingId(null);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.email.trim()) {
      setMessage('Please provide an email.');
      return;
    }
    if (editingId) {
      users.update(editingId, { email: draft.email.trim(), role: draft.role });
      setMessage(`User "${draft.email}" updated.`);
    } else {
      users.create({ email: draft.email.trim(), role: draft.role });
      setMessage(`User "${draft.email}" created.`);
    }
    reset();
  }

  function onEdit(u: ManagedUser) {
    setDraft({ email: u.email, role: u.role });
    setEditingId(u.id);
    setMessage(null);
  }

  function onDelete(u: ManagedUser) {
    users.remove(u.id);
    setMessage(`User "${u.email}" deleted.`);
    if (editingId === u.id) reset();
  }

  return (
    <section aria-labelledby="users-heading">
      <div className="toolbar">
        <h1 id="users-heading">Users</h1>
      </div>
      {message && <div role="status" className="banner success">{message}</div>}

      <form onSubmit={onSubmit} aria-label={editingId ? 'Edit user form' : 'Create user form'} className="inline">
        <label>
          Email
          <input
            name="email"
            type="email"
            placeholder="user@acme.test"
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            required
          />
        </label>
        <label>
          Role
          <select
            name="role"
            value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value as ManagedUser['role'] })}
          >
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>
        </label>
        <button type="submit" aria-label={editingId ? 'Save user' : 'Create user'}>
          {editingId ? 'Save user' : 'Create user'}
        </button>
        {editingId && (
          <button type="button" className="secondary" aria-label="Cancel edit" onClick={reset}>
            Cancel edit
          </button>
        )}
      </form>

      <table aria-label="Users table">
        <thead>
          <tr>
            <th scope="col">Email</th>
            <th scope="col">Role</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.items.map((u) => (
            <tr key={u.id} data-testid={`user-row-${u.id}`}>
              <td>{u.email}</td>
              <td>{u.role}</td>
              <td className="row-actions">
                <button type="button" aria-label={`Edit user ${u.email}`} onClick={() => onEdit(u)}>
                  Edit
                </button>
                <button type="button" className="danger" aria-label={`Delete user ${u.email}`} onClick={() => onDelete(u)}>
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
