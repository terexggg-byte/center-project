import React, { useState, useEffect } from 'react';
import ScheduleForm from './ScheduleForm';
import { collection, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { Trash2, Edit, Plus } from 'lucide-react';

export default function ScheduleManager({ db, appId, settings, showNotification }) {
  const [list, setList] = useState([]);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!db || !appId) return;
    const colRef = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
    // lightweight snapshot
    const unsub = onSnapshot(colRef, (snap) => {
      const arr = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setList(arr);
    }, (e) => {
      console.error('schedules onSnapshot error', e);
    });
    return () => unsub();
  }, [db, appId]);

  const handleSave = async (payload) => {
    if (!db || !appId) return;
    setLoading(true);
    try {
      if (payload.id) {
        const dref = doc(db, 'artifacts', appId, 'public', 'data', 'schedules', payload.id);
        await updateDoc(dref, { ...payload, updatedAt: serverTimestamp() });
        showNotification('تم تعديل الموعد');
      } else {
        const colRef = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
        await addDoc(colRef, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        showNotification('تم إضافة الموعد');
      }
      setEditing(null);
    } catch (e) {
      console.error(e);
      showNotification('خطأ أثناء الحفظ', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('هل تريد حذف الموعد؟')) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'schedules', id));
      showNotification('تم الحذف');
    } catch (e) {
      console.error(e);
      showNotification('خطأ أثناء الحذف', 'error');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold">جداول المواعيد الأسبوعية</h3>
        <button onClick={() => setEditing({})} className="bg-amber-600 text-white px-3 py-2 rounded-xl flex items-center gap-2"><Plus size={14}/> جديد</button>
      </div>

      <div className="space-y-3">
        {editing ? (
          <ScheduleForm initial={editing} grades={settings.grades || []} groups={settings.groups || []} onCancel={() => setEditing(null)} onSave={handleSave} />
        ) : (
          <div className="space-y-2">
            {list.length === 0 ? (
              <div className="text-sm text-gray-500">لا توجد مواعيد مسجلة</div>
            ) : (
              list.map(item => (
                <div key={item.id} className="flex items-center justify-between gap-2 p-3 border rounded-lg">
                  <div>
                    <div className="font-bold">الصف: {settings.grades?.find(g => g.id === item.gradeId)?.name || item.gradeId} - مجموعة: {item.group}</div>
                    <div className="text-xs text-gray-500">اليوم: {['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'][item.dayOfWeek || 0]} • {item.startTime} - {item.endTime}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setEditing(item)} className="p-2 bg-gray-100 rounded-lg"><Edit size={14}/></button>
                    <button onClick={() => handleDelete(item.id)} className="p-2 bg-gray-100 rounded-lg text-red-600"><Trash2 size={14}/></button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
