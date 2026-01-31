import React, { useState, useEffect } from 'react';
import { scheduleKey } from '../utils/scheduleUtils';

export default function ScheduleForm({ initial = {}, grades = [], groups = [], onCancel, onSave }) {
  const [form, setForm] = useState({
    gradeId: initial.gradeId || (grades[0]?.id || ''),
    group: initial.group || (groups[0] || ''),
    dayOfWeek: typeof initial.dayOfWeek === 'number' ? initial.dayOfWeek : 0,
    startTime: initial.startTime || '16:00',
    endTime: initial.endTime || '17:30',
    active: typeof initial.active === 'boolean' ? initial.active : true,
  });

  useEffect(() => setForm({
    gradeId: initial.gradeId || (grades[0]?.id || ''),
    group: initial.group || (groups[0] || ''),
    dayOfWeek: typeof initial.dayOfWeek === 'number' ? initial.dayOfWeek : 0,
    startTime: initial.startTime || '16:00',
    endTime: initial.endTime || '17:30',
    active: typeof initial.active === 'boolean' ? initial.active : true,
  }), [initial, grades, groups]);

  const submit = (e) => {
    e.preventDefault();
    if (!form.gradeId) return alert('اختر الصف');
    if (!form.group) return alert('اختر المجموعة');
    onSave({ ...initial, ...form });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <select value={form.gradeId} onChange={e => setForm({ ...form, gradeId: e.target.value })} className="p-2 rounded-xl border">
          {grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <select value={form.group} onChange={e => setForm({ ...form, group: e.target.value })} className="p-2 rounded-xl border">
          {groups.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <select value={form.dayOfWeek} onChange={e => setForm({ ...form, dayOfWeek: Number(e.target.value) })} className="p-2 rounded-xl border">
          <option value={0}>الأحد</option>
          <option value={1}>الاثنين</option>
          <option value={2}>الثلاثاء</option>
          <option value={3}>الأربعاء</option>
          <option value={4}>الخميس</option>
          <option value={5}>الجمعة</option>
          <option value={6}>السبت</option>
        </select>
        <input type="time" value={form.startTime} onChange={e => setForm({ ...form, startTime: e.target.value })} className="p-2 rounded-xl border" />
        <input type="time" value={form.endTime} onChange={e => setForm({ ...form, endTime: e.target.value })} className="p-2 rounded-xl border" />
      </div>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
          مفعل
        </label>
      </div>

      <div className="flex gap-2">
        <button type="submit" className="flex-1 bg-amber-600 text-white py-2 rounded-xl">حفظ</button>
        <button type="button" onClick={onCancel} className="flex-1 bg-gray-100 py-2 rounded-xl">إلغاء</button>
      </div>
    </form>
  );
}
