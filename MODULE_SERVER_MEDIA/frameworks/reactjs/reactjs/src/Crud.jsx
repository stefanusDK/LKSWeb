import { useEffect, useState } from 'react';
import { api } from './api';

const price = (name, label, min = 0) => ({ name, label, type: 'number', min, max: 1000000 });
const config = {
  branch: { list: 'branches', key: 'slug', edit: true, fields: [{ name: 'name', label: 'Name' }] },
  room: {
    list: 'rooms', key: 'id', edit: true,
    fields: [
      { name: 'name', label: 'Name' },
      { name: 'branch_slug', label: 'Branch', type: 'select' },
      price('base_price', 'Base price / hour', 1000),
      price('additional_friday_price', 'Friday extra'),
      price('additional_saturday_price', 'Saturday extra'),
      price('additional_monday_price', 'Monday extra'),
    ],
  },
  activity: {
    list: 'activities', key: 'id', edit: false,
    fields: [
      { name: 'name', label: 'Name' },
      { name: 'duration', label: 'Duration (minutes)', type: 'number', min: 1 },
      { name: 'organizer_id', label: 'Organizer user ID', type: 'number', min: 1 },
    ],
  },
};

export default function Crud({ type }) {
  const { list, key, edit, fields } = config[type];
  const columns = type === 'activity' ? fields.slice(0, 2) : fields;
  const [rows, setRows] = useState([]);
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState({});
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const load = () => api(`/${type}`).then((d) => setRows(d[list])).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    if (type === 'room') api('/branch').then((d) => setBranches(d.branches)).catch((e) => setError(e.message));
  }, []);

  const reset = () => { setForm({}); setEditing(null); setError(''); };

  async function save(e) {
    e.preventDefault();
    try {
      await api(editing ? `/${type}/${editing}` : `/${type}`, editing ? 'PUT' : 'POST', form);
      reset(); load();
    } catch (err) { setError(err.message); }
  }

  async function remove(row) {
    if (!confirm(`Delete ${row.name}?`)) return;
    try { await api(`/${type}/${row[key]}`, 'DELETE'); reset(); load(); }
    catch (err) { setError(err.message); }
  }

  function startEdit(row) {
    const values = Object.fromEntries(fields.map((f) => [f.name, row[f.name] ?? '']));
    if (type === 'room') {
      const b = branches.find((x) => x.slug === row.branch_slug || x.name === row.branch_slug?.trim());
      values.branch_slug = b?.slug ?? '';
    }
    setForm(values); setEditing(row[key]); setError('');
  }

  return (
    <>
      <form onSubmit={save}>
        {fields.map(({ label, type: kind, ...f }) => {
          const props = {
            ...f, required: true, value: form[f.name] ?? '',
            onChange: (e) => setForm({ ...form, [f.name]: e.target.value }),
          };
          return (
            <label key={f.name}>{label}
              {kind === 'select' ? (
                <select {...props}>
                  <option value="">Choose branch</option>
                  {branches.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
                </select>
              ) : <input type={kind || 'text'} {...props} />}
            </label>
          );
        })}
        <button>{editing ? 'Save changes' : `Add ${type}`}</button>
        {editing && <button type="button" onClick={reset}>Cancel</button>}
      </form>
      {error && <p className="error">{error}</p>}
      <div className="table"><table>
        <thead><tr>{columns.map((f) => <th key={f.name}>{f.label}</th>)}<th>Actions</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {columns.map((f) => <td key={f.name}>{r[f.name]}</td>)}
              <td>
                {edit && <button onClick={() => startEdit(r)}>Edit</button>}
                <button onClick={() => remove(r)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}