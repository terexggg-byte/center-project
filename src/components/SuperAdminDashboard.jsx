import React, { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';

export default function SuperAdminDashboard({ db }) {
  const [centers, setCenters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [centerForm, setCenterForm] = useState({ centerId: '', name: '', timezone: '' });
  const [userForm, setUserForm] = useState({ uid: '', role: 'centerAdmin', centerId: '' });
  const [message, setMessage] = useState(null);
  const auth = getAuth();

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const snap = await getDocs(collection(db, 'centers'));
        const arr = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (mounted) setCenters(arr);
      } catch (e) {
        console.error('load centers', e);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [db]);

  const getAuthToken = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('غير مصرح');
    return await user.getIdToken();
  };

  const handleCreateCenter = async (e) => {
    e.preventDefault();
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/createCenter', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(centerForm),
      });
      const data = await res.json();
      setMessage(data.message || 'تم');
      if (data.success) {
        const snap = await getDocs(collection(db, 'centers'));
        setCenters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setCenterForm({ centerId: '', name: '', timezone: '' });
      }
    } catch (e) {
      console.error(e);
      setMessage(e.message || 'خطأ');
    }
  };

  const handleSetUserRole = async (e) => {
    e.preventDefault();
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/setUserRole', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userForm),
      });
      const data = await res.json();
      setMessage(data.message || 'تم');
      if (data.success) {
        setUserForm({ uid: '', role: 'centerAdmin', centerId: '' });
      }
    } catch (e) {
      console.error(e);
      setMessage(e.message || 'خطأ');
    }
  };

  const handleMigrate = async (apply = false) => {
    setMessage('جارٍ التشغيل...');
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/migrateAddCenterId', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ apply }),
      });
      const data = await res.json();
      setMessage(JSON.stringify(data));
      if (data.success) {
        const snap = await getDocs(collection(db, 'centers'));
        setCenters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }
    } catch (e) {
      console.error(e);
      setMessage(e.message || 'خطأ');
    }
  };

  return (
    <div>
      <h2 className="text-lg font-bold mb-3">لوحة السوبر أدمن</h2>

      <section className="mb-6">
        <h3 className="font-semibold">السناتر</h3>
        {loading ? <div>جارٍ التحميل...</div> : (
          <ul className="space-y-2">
            {centers.map(c => (
              <li key={c.id} className="p-2 border rounded">{c.id} — {c.name || ''}</li>
            ))}
          </ul>
        )}

        <form onSubmit={handleCreateCenter} className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input placeholder="centerId" value={centerForm.centerId} onChange={e => setCenterForm({...centerForm, centerId: e.target.value})} className="p-2 border rounded" />
          <input placeholder="name" value={centerForm.name} onChange={e => setCenterForm({...centerForm, name: e.target.value})} className="p-2 border rounded" />
          <button className="bg-amber-600 text-white p-2 rounded">إنشاء سنتر</button>
        </form>
      </section>

      <section className="mb-6">
        <h3 className="font-semibold">ترحيل centerId (Backfill)</h3>
        <p className="text-sm text-gray-500 mb-2">يمكنك تشغيل فحص dry-run أولاً ثم التطبيق الفعلي. هذه العملية تتطلب صلاحية السوبر أدمن.</p>
        <div className="flex gap-2">
          <button onClick={() => handleMigrate(false)} className="px-3 py-2 bg-yellow-500 text-white rounded">Dry-run</button>
          <button onClick={() => { if (!confirm('هل تريد تطبيق الترحيل فعلياً؟ هذا سيعدّل قاعدة البيانات.')) return; handleMigrate(true); }} className="px-3 py-2 bg-red-600 text-white rounded">تطبيق الترحيل</button>
        </div>
      </section>

      <section>
        <h3 className="font-semibold">إدارة صلاحيات المستخدمين</h3>
        <form onSubmit={handleSetUserRole} className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input placeholder="UID" value={userForm.uid} onChange={e => setUserForm({...userForm, uid: e.target.value})} className="p-2 border rounded" />
          <select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})} className="p-2 border rounded">
            <option value="superAdmin">superAdmin</option>
            <option value="centerAdmin">centerAdmin</option>
            <option value="staff">staff</option>
            <option value="student">student</option>
          </select>
          <input placeholder="centerId (optional)" value={userForm.centerId} onChange={e => setUserForm({...userForm, centerId: e.target.value})} className="p-2 border rounded" />
        </form>
        <div className="mt-2">
          <button onClick={handleSetUserRole} className="bg-blue-600 text-white p-2 rounded">تعيين صلاحية</button>
        </div>
      </section>

      {message && <div className="mt-4 p-2 border rounded">{message}</div>}
    </div>
  );
}
