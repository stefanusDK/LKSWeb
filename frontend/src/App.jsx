import { useEffect, useState } from 'react';

const HOST = 'http://localhost/XX_MODULE_SERVER/BACKEND'; // ganti XX

async function api(url, method = 'GET', body) {
  const token = JSON.parse(localStorage.getItem('user'))?.token;
  const res = await fetch(HOST + '/api' + url, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: body && JSON.stringify(body),
  });
  const json = res.status === 204 ? {} : await res.json();
  if (!res.ok) {
    if (token && json.status === 'auth_fail') { localStorage.clear(); location.reload(); }
    throw new Error(Object.values(json.errors || {}).flat().join(' ') || json.message);
  }
  return json.data;
}

const num = (name, min = 0, max = 1000000) => ({ name, type: 'number', min, max });
const pages = {
  branch: { list: 'branches', id: 'slug', fields: [{ name: 'name' }] },
  room: {
    list: 'rooms',
    fields: [
      { name: 'name' }, { name: 'branch_slug', from: 'branch' },
      num('base_price', 1000), num('additional_friday_price'),
      num('additional_saturday_price'), num('additional_monday_price'),
    ],
  },
  activity: {
    list: 'activities', noEdit: true,
    fields: [{ name: 'name' }, num('duration', 1), num('organizer_id', 1)],
    columns: ['name', 'duration'],
  },
  schedule: {
    list: 'schedules',
    fields: [
      { name: 'room_id', from: 'room' }, { name: 'activity_id', from: 'activity' },
      { name: 'start_at', type: 'datetime-local' },
    ],
    columns: ['branch', 'room', 'activity', 'duration', 'start_at', 'end_at'],
  },
};

function Crud({ page, admin }) {
  const { list, id = 'id', fields, noEdit, columns = fields.map((f) => f.name) } = pages[page];
  const [rows, setRows] = useState([]);
  const [options, setOptions] = useState({});
  const [form, setForm] = useState({});
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');

  const fail = (e) => setError(e.message);
  const load = () => api('/v1/' + page).then((d) => setRows(d[list])).catch(fail);

  useEffect(() => {
    load();
    fields.filter((f) => f.from).forEach((f) =>
      api('/v1/' + f.from).then((d) => {
        const items = d[pages[f.from].list].map((x) => [x[pages[f.from].id || 'id'], x.name]);
        setOptions((old) => ({ ...old, [f.name]: items }));
      }).catch(fail)
    );
  }, []);

  const reset = () => { setForm({}); setEditId(null); setError(''); };

  async function save(e) {
    e.preventDefault();
    const body = { ...form };
    if (body.start_at) body.start_at = (body.start_at.replace('T', ' ') + ':00').slice(0, 19);
    try {
      await api('/v1/' + page + (editId ? '/' + editId : ''), editId ? 'PUT' : 'POST', body);
      reset(); load();
    } catch (err) { fail(err); }
  }

  async function remove(row) {
    if (!confirm('Delete this data?')) return;
    try { await api(`/v1/${page}/${row[id]}`, 'DELETE'); reset(); load(); }
    catch (err) { fail(err); }
  }

  function edit(row) {
    const data = {};
    fields.forEach(({ name }) => {
      const value = row[name] ?? row[name.replace('_id', '')];
      const match = options[name]?.find(([v, label]) => v == value || label === value);
      data[name] = match ? match[0] : String(value).replace(' ', 'T');
    });
    setForm(data); setEditId(row[id]);
  }

  return (
    <>
      <form onSubmit={save}>
        {fields.map(({ from, name, ...props }) => {
          const common = {
            required: true, value: form[name] ?? '',
            onChange: (e) => setForm({ ...form, [name]: e.target.value }),
          };
          return (
            <p key={name}>
              <label>{name}{' '}
                {from ? (
                  <select {...common}>
                    <option value="">Choose</option>
                    {options[name]?.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                ) : <input {...props} {...common} />}
              </label>
            </p>
          );
        })}
        <button>{editId ? 'Update' : 'Add'}</button>
        {editId && <button type="button" onClick={reset}>Cancel</button>}
      </form>
      <p style={{ color: 'red' }}>{error}</p>
      <table border="1" cellPadding="6">
        <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}{admin && <th>action</th>}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((c) => <td key={c}>{row[c]}</td>)}
              {admin && (
                <td>
                  {!noEdit && <button onClick={() => edit(row)}>Edit</button>}
                  <button onClick={() => remove(row)}>Delete</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Booked() {
  const [branches, setBranches] = useState([]);
  const [filter, setFilter] = useState({});
  const [data, setData] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/v1/branch').then((d) => setBranches(d.branches)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    api('/booked-rooms?' + query).then((d) => setData(d.booked_rooms)).catch((e) => setError(e.message));
  }, [filter]);

  return (
    <>
      <select onChange={(e) => setFilter({ ...filter, branch_slug: e.target.value })}>
        <option value="">All branches</option>
        {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
      </select>
      <input type="date" onChange={(e) => setFilter({ ...filter, date: e.target.value })} />
      <p style={{ color: 'red' }}>{error}</p>
      {data.map(({ room, activities }) => (
        <div key={room.id}>
          <h3>{room.name}</h3>
          <ul>
            {activities.map((a, i) => (
              <li key={i}>{a.name}: {a.start_at} - {a.end_at}, Rp{a.price}</li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

export default function App() {
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')));
  const [current, setCurrent] = useState('');
  const [error, setError] = useState('');

  const admin = user?.role === 'admin';
  const menu = admin ? ['branch', 'room', 'activity', 'schedule'] : ['schedule', 'booked room'];
  const page = menu.includes(current) ? current : menu[0];

  useEffect(() => { document.title = user ? page : 'Login'; }, [user, page]);

  async function login(e) {
    e.preventDefault();
    try {
      const data = await api('/v1/auth/login', 'POST', Object.fromEntries(new FormData(e.target)));
      localStorage.setItem('user', JSON.stringify(data));
      setUser(data); setError('');
    } catch (err) { setError(err.message); }
  }

  async function logout() {
    await api('/v1/auth/logout', 'POST').catch(() => {});
    localStorage.clear();
    setUser(null); setCurrent('');
  }

  if (!user) return (
    <form onSubmit={login}>
      <h1>Login</h1>
      <p><input name="username" placeholder="Username" required minLength="3" /></p>
      <p><input name="password" type="password" placeholder="Password" required minLength="6" /></p>
      <button>Login</button>
      <p style={{ color: 'red' }}>{error}</p>
    </form>
  );

  return (
    <>
      <nav>
        {menu.map((m) => <button key={m} onClick={() => setCurrent(m)}>{m}</button>)}
        {' '}{user.full_name || user.name || user.username}{' '}
        <button onClick={logout}>Logout</button>
      </nav>
      <h1>{page}</h1>
      {page === 'booked room' ? <Booked /> : <Crud key={page} page={page} admin={admin} />}
    </>
  );
}