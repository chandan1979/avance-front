import { adminUsers } from "./users.data";

function UsersStatusPage() {
  return (
    <div className="management-page">
      <header className="page-heading">
        <div>
          <h1>Users &amp; Status</h1>
          <p>
            Manage users created by the administrator and review their current
            access status.
          </p>
        </div>
      </header>
      <section className="management-metrics">
        <article>
          <span>Total Users</span>
          <strong>{adminUsers.length}</strong>
          <small>Admin-created accounts</small>
        </article>
        <article>
          <span>Active Users</span>
          <strong>
            {adminUsers.filter((user) => user.status === "Active").length}
          </strong>
          <small>Can access the workspace</small>
        </article>
        <article>
          <span>Inactive Users</span>
          <strong>
            {adminUsers.filter((user) => user.status === "Inactive").length}
          </strong>
          <small>Access currently disabled</small>
        </article>
      </section>
      <section className="users-list-card">
        <div className="users-list-head">
          <div>
            <h2>Users List</h2>
            <p>Account ownership, roles and status.</p>
          </div>
          <span>{adminUsers.length} Users</span>
        </div>
        <div className="users-table-wrap">
          <table className="users-table">
            <thead>
              <tr>
                <th>User Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {adminUsers.map((user) => (
                <tr key={user.email}>
                  <td>
                    <div className="user-cell">
                      <span className="user-avatar">{user.initials}</span>
                      <strong>{user.name}</strong>
                    </div>
                  </td>
                  <td>{user.email}</td>
                  <td className="mono">{user.phone}</td>
                  <td>
                    <span className="role-chip">{user.role}</span>
                  </td>
                  <td>
                    <span
                      className={`user-status ${user.status.toLowerCase()}`}
                    >
                      <i />
                      {user.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default UsersStatusPage;
