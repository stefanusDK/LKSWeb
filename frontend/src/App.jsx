import { useEffect, useState } from 'react';


const seed = {
  branch: [{ id: 1, name: 'Floor 1', slug: 'floor-1' }],
  room: [{ id: 1, name: 'Florest Room', branch_slug: 'floor-1', base_price: 50000,
    additional_friday_price: 5000, additional_saturday_price: 6000, additional_monday_price: 15000 }],
  activity: [{ id: 1, name: 'WebTech TV Talk Show', duration: 300, organizer_id: 2 }],
  schedule: [],
};
const users = [
  { id: 1, username: 'admin', password: 'adminP@ssW0rd', role: 'admin' },
  { id: 2, username: 'budi.budiman', password: 'Budi1928', role: 'user' },
];

const stamp = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
const time = (s) => new Date(s.replace(' ', 'T'));

async function api(url, method = 'GET', body) {
  const db = JSON.parse(localStorage.getItem('db')) || structuredClone(seed);
  const user = JSON.parse(localStorage.getItem('user'));
  const [path, query] = url.split('?');

  if (path === '/v1/auth/login') {
    const found = users.find((u) => u.username === body.username && u.password === body.password);
    if (!found) throw new Error('Username or password you entered is incorrect.');
    const { password, ...data } = found;
    return { ...data, token: 'dummy' };
  }
  if (path === '/v1/auth/logout') return {};

  const find = (table, id) => db[table].find((x) => x.id == id);
  const detail = (s) => {
    const room = find('room', s.room_id);
    const activity = find('activity', s.activity_id);
    const start = time(s.start_at);
    const end = new Date(+start + (activity?.duration || 0) * 60000);
    return { ...s, start, end, roomData: room, activityData: activity,
      branch: db.branch.find((b) => b.slug === room?.branch_slug)?.name,
      room: room?.name, activity: activity?.name,
      duration: activity?.duration + ' min', end_at: stamp(end) };
  };

  if (path === '/booked-rooms') {
    const filter = new URLSearchParams(query);
    const mine = db.schedule.map(detail).filter((s) =>
      s.activityData?.organizer_id == user.id && s.roomData &&
      (!filter.get('branch_slug') || s.roomData.branch_slug === filter.get('branch_slug')) &&
      (!filter.get('date') || s.start_at.startsWith(filter.get('date'))));
    return { booked_rooms: db.room.filter((r) => mine.some((s) => s.room_id == r.id)).map((r) => ({
      room: r,
      activities: mine.filter((s) => s.room_id == r.id).map((s) => {
        const day = { 1: 'monday', 5: 'friday', 6: 'saturday' }[s.start.getDay()];
        const price = r.base_price * s.activityData.duration / 60 + Number(day ? r[`additional_${day}_price`] : 0);
        return { name: s.activity, price, start_at: s.start_at, end_at: s.end_at };
      }),
    })) };
  }

  const [, , table, key] = path.split('/');
  const idField = table === 'branch' ? 'slug' : 'id';
  const index = db[table].findIndex((x) => String(x[idField]) === key);

  if (method === 'GET') {
    const names = { branch: 'branches', room: 'rooms', activity: 'activities', schedule: 'schedules' };
    let rows = db[table];
    if (table === 'schedule') rows = rows.map(detail);
    if (table === 'activity' && user.role !== 'admin') rows = rows.filter((a) => a.organizer_id == user.id);
    return { [names[table]]: rows };
  }

  if (method === 'DELETE') db[table].splice(index, 1);
  else {
    const row = { ...db[table][index], ...body };
    if (!key) row.id = Date.now();
    if (table === 'branch') row.slug = row.name.toLowerCase().replace(/\s+/g, '-');
    if (table === 'schedule') {
      const next = detail(row);
      const clash = db.schedule.filter((s) => s.id !== row.id && s.room_id == row.room_id)
        .map(detail).some((s) => next.start < s.end && next.end > s.start);
      if (clash) throw new Error('Schedule is overlapped with other exist schedule');
    }
    if (table === 'branch' && key) {
      db.room.forEach((r) => { if (r.branch_slug === key) r.branch_slug = row.slug; });
    }
    if (key) db[table][index] = row;
    else db[table].push(row);
  }
  localStorage.setItem('db', JSON.stringify(db));
  return {};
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
      data[name] = name === 'start_at' ? row[name].replace(' ', 'T') : row[name];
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
      <table border="1" cellPadding="6" style={{ margin: 'auto' }}>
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

  useEffect(() => { api('/v1/branch').then((d) => setBranches(d.branches)); }, []);
  useEffect(() => {
    const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    api('/booked-rooms?' + query).then((d) => setData(d.booked_rooms));
  }, [filter]);

  return (
    <>
      <select onChange={(e) => setFilter({ ...filter, branch_slug: e.target.value })}>
        <option value="">All branches</option>
        {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
      </select>
      <input type="date" onChange={(e) => setFilter({ ...filter, date: e.target.value })} />
      {!data.length && <p>No booked rooms.</p>}
      {data.map(({ room, activities }) => (
        <div key={room.id}>
          <h3>{room.name}</h3>
          {activities.map((a, i) => (
            <p key={i}>{a.name}: {a.start_at} - {a.end_at}, Rp{a.price}</p>
          ))}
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

  function logout() {
    localStorage.removeItem('user');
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
        {' '}{user.username}{' '}
        <button onClick={logout}>Logout</button>
      </nav>
      <h1>{page}</h1>
      {page === 'booked room' ? <Booked /> : <Crud key={page} page={page} admin={admin} />}
    </>
  );
}