import { useAuth } from '../state/AuthContext';
import { useData } from '../state/DataContext';

export function DashboardPage() {
  const { user } = useAuth();
  const { products, tasks, users } = useData();
  return (
    <section aria-labelledby="dashboard-heading">
      <h1 id="dashboard-heading">Dashboard</h1>
      <p>Welcome back, {user?.name}.</p>
      <ul aria-label="Summary stats">
        <li>
          <strong>Products:</strong> <span data-testid="stat-products">{products.items.length}</span>
        </li>
        <li>
          <strong>Tasks:</strong> <span data-testid="stat-tasks">{tasks.items.length}</span>
        </li>
        <li>
          <strong>Users:</strong> <span data-testid="stat-users">{users.items.length}</span>
        </li>
      </ul>
    </section>
  );
}
