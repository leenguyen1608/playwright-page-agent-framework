import { useState } from 'react';
import { useData } from '../state/DataContext';
import type { Task } from '../state/DataContext';

type Draft = { title: string; status: Task['status']; assignee: string };
const empty: Draft = { title: '', status: 'todo', assignee: '' };

export function TasksPage() {
  const { tasks } = useData();
  const [draft, setDraft] = useState<Draft>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function reset() {
    setDraft(empty);
    setEditingId(null);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.assignee.trim()) {
      setMessage('Please fill in all task fields.');
      return;
    }
    if (editingId) {
      tasks.update(editingId, { title: draft.title.trim(), status: draft.status, assignee: draft.assignee.trim() });
      setMessage(`Task "${draft.title}" updated.`);
    } else {
      tasks.create({ title: draft.title.trim(), status: draft.status, assignee: draft.assignee.trim() });
      setMessage(`Task "${draft.title}" created.`);
    }
    reset();
  }

  function onEdit(t: Task) {
    setDraft({ title: t.title, status: t.status, assignee: t.assignee });
    setEditingId(t.id);
    setMessage(null);
  }

  function onDelete(t: Task) {
    tasks.remove(t.id);
    setMessage(`Task "${t.title}" deleted.`);
    if (editingId === t.id) reset();
  }

  return (
    <section aria-labelledby="tasks-heading">
      <div className="toolbar">
        <h1 id="tasks-heading">Tasks</h1>
      </div>
      {message && <div role="status" className="banner success">{message}</div>}

      <form onSubmit={onSubmit} aria-label={editingId ? 'Edit task form' : 'Create task form'} className="inline">
        <label>
          Task title
          <input
            name="title"
            placeholder="What needs doing?"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            required
          />
        </label>
        <label>
          Status
          <select
            name="status"
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value as Task['status'] })}
          >
            <option value="todo">To do</option>
            <option value="doing">Doing</option>
            <option value="done">Done</option>
          </select>
        </label>
        <label>
          Assignee
          <input
            name="assignee"
            placeholder="alice@acme.test"
            value={draft.assignee}
            onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}
            required
          />
        </label>
        <button type="submit" aria-label={editingId ? 'Save task' : 'Create task'}>
          {editingId ? 'Save task' : 'Create task'}
        </button>
        {editingId && (
          <button type="button" className="secondary" aria-label="Cancel edit" onClick={reset}>
            Cancel edit
          </button>
        )}
      </form>

      <table aria-label="Tasks table">
        <thead>
          <tr>
            <th scope="col">Title</th>
            <th scope="col">Status</th>
            <th scope="col">Assignee</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tasks.items.map((t) => (
            <tr key={t.id} data-testid={`task-row-${t.id}`}>
              <td>{t.title}</td>
              <td>{t.status}</td>
              <td>{t.assignee}</td>
              <td className="row-actions">
                <button type="button" aria-label={`Edit task ${t.title}`} onClick={() => onEdit(t)}>
                  Edit
                </button>
                <button type="button" className="danger" aria-label={`Delete task ${t.title}`} onClick={() => onDelete(t)}>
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
