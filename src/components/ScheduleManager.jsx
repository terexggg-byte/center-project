import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, writeBatch } from 'firebase/firestore';
import { Copy, Trash2, Edit, Plus, Calendar, Clock, AlertCircle, CheckCircle, Download, Eye, X, Save } from 'lucide-react';
import { formatTime12H, validateSchedule, findConflictsForSchedule, calculateScheduleStats } from '../utils/scheduleUtils';

const WEEKDAYS = [
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الاثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' },
  { id: 6, name: 'السبت' }
];

const DEFAULT_FORM_STATE = {
  grade: '',
  group: '',
  day: 1,
  start: '14:00',
  end: '15:30',
  notes: '',
  maxStudents: null
};

export default function ScheduleManager({ db, appId, settings = {}, students = [] }) {
  const [schedules, setSchedules] = useState([]);
  const [form, setForm] = useState(DEFAULT_FORM_STATE);
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState({ grade: '', group: '', day: '' });
  const [stats, setStats] = useState({});
  const [searchText, setSearchText] = useState('');
  const [viewMode, setViewMode] = useState('list');
  const [sortBy, setSortBy] = useState('day');
  const [expandedId, setExpandedId] = useState(null);
  const [toast, setToast] = useState(null);
  const [selectedSchedules, setSelectedSchedules] = useState([]);
  const [validationErrors, setValidationErrors] = useState({});
  const [conflicts, setConflicts] = useState([]);
  const [crossClassConflicts, setCrossClassConflicts] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);

  useEffect(() => {
    if (!appId || !db) return;
    const schedulesCollection = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
    const unsubscribe = onSnapshot(schedulesCollection, (snapshot) => {
      try {
        const schedulesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setSchedules(schedulesData);
        const calculatedStats = calculateScheduleStats(schedulesData, students);
        setStats(calculatedStats);
      } catch (error) {
        console.error('Error loading schedules:', error);
        showToast('خطأ في تحميل الجداول', 'error');
      }
    });
    return () => unsubscribe();
  }, [db, appId]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast(null), 3000);
  }, []);

  // تحديث الأخطاء والتنبيهات تلقائياً عند تغيير الـ form
  useEffect(() => {
    const errors = {};

    if (!form.grade) errors.grade = 'الصف مطلوب';
    if (!form.group) errors.group = 'المجموعة مطلوبة';
    if (!form.start) errors.start = 'وقت البداية مطلوب';
    if (!form.end) errors.end = 'وقت النهاية مطلوب';

    if (form.start && form.end) {
      const validation = validateSchedule({ ...form, grade: form.grade, group: form.group });
      if (!validation.isValid) errors.time = validation.errors[0];
    }

    const newSchedule = { ...form, grade: form.grade, group: form.group, day: Number(form.day) };
    const conflictingSchedules = findConflictsForSchedule(
      newSchedule,
      schedules.filter(s => s.id !== editingId),
      editingId
    );

    // Check for cross-class conflicts (different grades/groups at same time)
    const crossConflicts = schedules.filter(s => {
      if (s.id === editingId) return false;
      if (s.day !== newSchedule.day) return false;
      if (s.grade === newSchedule.grade && s.group === newSchedule.group) return false;
      
      const start1 = parseInt(s.start.split(':')[0]) * 60 + parseInt(s.start.split(':')[1]);
      const end1 = parseInt(s.end.split(':')[0]) * 60 + parseInt(s.end.split(':')[1]);
      const start2 = parseInt(newSchedule.start.split(':')[0]) * 60 + parseInt(newSchedule.start.split(':')[1]);
      const end2 = parseInt(newSchedule.end.split(':')[0]) * 60 + parseInt(newSchedule.end.split(':')[1]);
      
      return !(end1 <= start2 || start2 >= end1);
    });

    if (conflictingSchedules.length > 0) {
      setConflicts(conflictingSchedules);
    } else {
      setConflicts([]);
    }

    setCrossClassConflicts(crossConflicts);
    setValidationErrors(errors);
  }, [form, schedules, editingId]);

  const saveSchedule = async () => {
    // تعيين hasAttemptedSave عند محاولة الحفظ
    setHasAttemptedSave(true);
    
    // التحقق من وجود أخطاء
    if (Object.keys(validationErrors).length > 0) {
      showToast('يرجى تصحيح الأخطاء', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        grade: form.grade,
        group: form.group,
        day: Number(form.day),
        start: form.start,
        end: form.end,
        notes: form.notes || '',
        maxStudents: form.maxStudents ? Number(form.maxStudents) : null,
        timezone: 'Africa/Cairo',
        centerId: appId,
        updatedAt: new Date().toISOString()
      };

      const schedulesCollection = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');

      if (editingId) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'schedules', editingId), payload);
        showToast('تم تحديث الجدول بنجاح ✓', 'success');
      } else {
        payload.createdAt = new Date().toISOString();
        await addDoc(schedulesCollection, payload);
        showToast('تم إضافة جدول جديد بنجاح ✓', 'success');
      }

      resetForm();
    } catch (error) {
      console.error('Save error:', error);
      showToast(`خطأ: ${error.message}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const editSchedule = (schedule) => {
    setEditingId(schedule.id);
    setForm({
      grade: schedule.grade,
      group: schedule.group,
      day: Number(schedule.day),
      start: schedule.start,
      end: schedule.end,
      notes: schedule.notes || '',
      maxStudents: schedule.maxStudents || null
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteSchedule = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الجدول؟')) return;
    setIsLoading(true);
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'schedules', id));
      showToast('تم حذف الجدول بنجاح ✓', 'success');
      setSelectedSchedules(prev => prev.filter(sid => sid !== id));
    } catch (error) {
      console.error('Delete error:', error);
      showToast('خطأ في الحذف', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const duplicateSchedule = async (schedule) => {
    if (!window.confirm('هل تريد نسخ هذا الجدول؟')) return;
    setIsLoading(true);
    try {
      const newDay = (Number(schedule.day) + 1) % 7;
      const payload = { ...schedule, day: newDay, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), centerId: appId };
      delete payload.id;
      const schedulesCollection = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
      await addDoc(schedulesCollection, payload);
      const newDayName = WEEKDAYS.find(w => w.id === newDay)?.name;
      showToast(`تم النسخ ليوم ${newDayName} ✓`, 'success');
    } catch (error) {
      console.error('Duplicate error:', error);
      showToast('خطأ في النسخ', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSelectedSchedules = async () => {
    if (selectedSchedules.length === 0) return;
    if (!window.confirm(`هل تريد حذف ${selectedSchedules.length} جدول؟`)) return;
    setIsLoading(true);
    try {
      const batch = writeBatch(db);
      selectedSchedules.forEach(id => {
        batch.delete(doc(db, 'artifacts', appId, 'public', 'data', 'schedules', id));
      });
      await batch.commit();
      setSelectedSchedules([]);
      showToast(`تم حذف ${selectedSchedules.length} جدول بنجاح ✓`, 'success');
    } catch (error) {
      console.error('Bulk delete error:', error);
      showToast('خطأ في الحذف الجماعي', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const exportToCSV = () => {
    if (filteredAndSortedSchedules.length === 0) {
      showToast('لا توجد جداول للتصدير', 'error');
      return;
    }
    const headers = ['الصف', 'المجموعة', 'اليوم', 'البداية', 'النهاية', 'المدة', 'الملاحظات', 'المدرس', 'الغرفة', 'الحد الأقصى'];
    const rows = filteredAndSortedSchedules.map(s => [
      settings.grades?.find(g => g.id === s.grade)?.name || s.grade,
      s.group,
      WEEKDAYS.find(w => w.id === s.day)?.name || s.day,
      formatTime12H(s.start),
      formatTime12H(s.end),
      calculateDuration(s.start, s.end),
      s.notes || '',
      s.instructorName || '',
      s.room || '',
      s.maxStudents || ''
    ]);
    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    downloadFile(csv, `جداول-${new Date().toLocaleDateString('ar-EG')}.csv`, 'text/csv');
    showToast('تم التصدير إلى CSV بنجاح', 'success');
  };

  const exportToJSON = () => {
    if (filteredAndSortedSchedules.length === 0) {
      showToast('لا توجد جداول للتصدير', 'error');
      return;
    }
    const data = {
      exportDate: new Date().toISOString(),
      totalSchedules: filteredAndSortedSchedules.length,
      schedules: filteredAndSortedSchedules.map(s => ({
        ...s,
        dayName: WEEKDAYS.find(w => w.id === s.day)?.name,
        gradeName: settings.grades?.find(g => g.id === s.grade)?.name
      }))
    };
    const json = JSON.stringify(data, null, 2);
    downloadFile(json, `جداول-${new Date().toLocaleDateString('ar-EG')}.json`, 'application/json');
    showToast('تم التصدير إلى JSON بنجاح', 'success');
  };

  const resetForm = () => {
    setForm(DEFAULT_FORM_STATE);
    setEditingId(null);
    setValidationErrors({});
    setConflicts([]);
    setCrossClassConflicts([]);
    setSelectedSchedules([]);
    setHasAttemptedSave(false);
  };

  const calculateDuration = (start, end) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const minutes = (eh * 60 + em) - (sh * 60 + sm);
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}س ${mins}د` : `${mins}د`;
  };

  const downloadFile = (content, filename, type) => {
    // إضافة UTF-8 BOM لدعم العربية في Excel والبرامج الأخرى
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + content], { type: `${type};charset=utf-8;` });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
  };

  const filteredAndSortedSchedules = useMemo(() => {
    let filtered = schedules.filter(s => {
      if (filter.grade && String(s.grade) !== String(filter.grade)) return false;
      if (filter.group && String(s.group) !== String(filter.group)) return false;
      if (filter.day && Number(s.day) !== Number(filter.day)) return false;
      if (searchText) {
        const search = searchText.toLowerCase();
        const gradeName = settings.grades?.find(g => g.id === s.grade)?.name || '';
        const allText = `${gradeName} ${s.group} ${s.notes || ''} ${s.instructorName || ''}`.toLowerCase();
        return allText.includes(search);
      }
      return true;
    });
    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'day': return a.day - b.day || a.start.localeCompare(b.start);
        case 'time': return a.start.localeCompare(b.start) || a.day - b.day;
        case 'grade': return String(a.grade).localeCompare(String(b.grade)) || a.day - b.day;
        default: return 0;
      }
    });
  }, [schedules, filter, searchText, sortBy, settings.grades]);

  const todaySchedules = useMemo(() => {
    return schedules.filter(s => Number(s.day) === new Date().getDay()).sort((a, b) => a.start.localeCompare(b.start));
  }, [schedules]);

  const calendarData = useMemo(() => {
    const data = {};
    filteredAndSortedSchedules.forEach(s => {
      if (!data[s.day]) data[s.day] = [];
      data[s.day].push(s);
    });
    return data;
  }, [filteredAndSortedSchedules]);

  const grades = settings.grades || [];
  const groups = settings.groups || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="text-blue-600 dark:text-blue-400" />
            إدارة الجداول الدراسية
          </h1>
        </div>

        {toast && (
          <div className={`fixed top-4 right-4 p-4 rounded-lg shadow-lg flex items-center gap-2 animate-in ${
            toast.type === 'success' ? 'bg-green-500 dark:bg-green-600 text-white' : 'bg-red-500 dark:bg-red-600 text-white'
          }`}>
            {toast.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
            {toast.message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="إجمالي الجداول" value={stats.total || 0} icon={Calendar} color="blue" />
          <StatCard title="فصول/مجموعات" value={Object.keys(stats.byGradeGroup || {}).length} icon={Calendar} color="green" />
          <StatCard title="جداول اليوم" value={todaySchedules.length} icon={Clock} color="purple" />
          <StatCard title="تضاربات" value={stats.conflicts?.length || 0} icon={AlertCircle} color={stats.conflicts?.length > 0 ? 'red' : 'emerald'} />
        </div>

        {stats.conflicts?.length > 0 && (
          <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 rounded-lg">
            <h3 className="font-bold text-red-700 dark:text-red-300 mb-2 flex items-center gap-2">
              <AlertCircle size={20} />
              ⚠️ تنبيهات تضاربات جداول
            </h3>
            <div className="space-y-2 text-sm text-red-600 dark:text-red-400">
              {stats.conflicts.slice(0, 3).map((item, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-red-500 mt-1">•</span>
                  <span>
                    <strong>{settings.grades?.find(g => g.id === item.schedule.grade)?.name} - {item.schedule.group}</strong>
                    {' في '}<strong>{WEEKDAYS.find(w => w.id === item.schedule.day)?.name}</strong>
                    {' ('}<strong>{item.conflicts.length} تضارب</strong>{')'}
                  </span>
                </div>
              ))}
              {stats.conflicts.length > 3 && <div className="text-red-600 dark:text-red-400">و {stats.conflicts.length - 3} تنبيهات أخرى</div>}
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
            {editingId ? <Edit size={20} /> : <Plus size={20} />}
            {editingId ? 'تعديل الجدول' : 'إضافة جدول جديد'}
          </h2>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">الصف *</label>
                <select value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  <option value="">اختر صف</option>
                  {grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">المجموعة *</label>
                <select value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  <option value="">اختر مجموعة</option>
                  {groups.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">اليوم *</label>
                <select value={form.day} onChange={(e) => setForm({ ...form, day: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  {WEEKDAYS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">وقت البداية *</label>
                <input type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition" />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">وقت النهاية *</label>
                <input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition" />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">المدة</label>
                <div className="px-3 py-2 rounded-lg border-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white font-medium">{form.start && form.end ? calculateDuration(form.start, form.end) : '-'}</div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">الحد الأقصى للطلاب</label>
                <input type="number" value={form.maxStudents || ''} onChange={(e) => setForm({ ...form, maxStudents: e.target.value ? Number(e.target.value) : null })} min="1" placeholder="بدون حد" className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">ملاحظات</label>
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="أضف ملاحظات إضافية..." rows="3" className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition resize-none" />
            </div>

            {(hasAttemptedSave || editingId) && Object.keys(validationErrors).length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 rounded">
                <h4 className="font-bold text-red-700 dark:text-red-300 mb-2 flex items-center gap-2">
                  <AlertCircle size={18} />
                  ❌ خطأ
                </h4>
                <ul className="space-y-1 text-sm text-red-600 dark:text-red-400">
                  {Object.entries(validationErrors).map(([key, error]) => (
                    <li key={key} className="flex items-start gap-2">
                      <span className="text-red-500 mt-1">•</span>
                      <span>{error}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(hasAttemptedSave || editingId) && crossClassConflicts.length > 0 && (
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border-l-4 border-yellow-500 p-4 rounded">
                <h4 className="font-bold text-yellow-700 dark:text-yellow-300 mb-2 flex items-center gap-2">
                  <AlertCircle size={18} />
                  ⚠️ تنبيه: جداول صفوف/مجموعات مختلفة في نفس الميعاد
                </h4>
                <div className="space-y-2 text-sm text-yellow-600 dark:text-yellow-400">
                  {crossClassConflicts.slice(0, 3).map((s, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-yellow-500 mt-1">•</span>
                      <span>
                        <strong>{settings.grades?.find(g => g.id === s.grade)?.name} - {s.group}</strong>
                        {' في نفس الموعد '}
                        {formatTime12H(s.start)} - {formatTime12H(s.end)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(hasAttemptedSave || editingId) && conflicts.length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 rounded">
                <h4 className="font-bold text-red-700 dark:text-red-300 mb-2 flex items-center gap-2">
                  <AlertCircle size={18} />
                  ❌ تضارب مع جداول نفس الصف</h4>
                <div className="space-y-2 text-sm text-red-600 dark:text-red-400">
                  {conflicts.slice(0, 2).map((s, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-red-500 mt-1">•</span>
                      <span>
                        {WEEKDAYS.find(w => w.id === s.day)?.name} - {formatTime12H(s.start)} إلى {formatTime12H(s.end)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-4">
              <button onClick={saveSchedule} disabled={isLoading} className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition">
                <Save size={18} />
                {editingId ? 'تحديث' : 'إضافة'} الجدول
              </button>

              {editingId && (
                <button onClick={resetForm} disabled={isLoading} className="bg-slate-400 hover:bg-slate-500 disabled:bg-slate-300 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition">
                  <X size={18} />
                  إلغاء
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <input type="text" placeholder="🔍 ابحث عن صف أو مجموعة..." value={searchText} onChange={(e) => setSearchText(e.target.value)} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition" />
            </div>

            <button onClick={() => setShowFilters(!showFilters)} className="p-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition">
              📊
            </button>

            <select value={viewMode} onChange={(e) => setViewMode(e.target.value)} className="px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
              <option value="list">عرض قائمة</option>
              <option value="calendar">عرض تقويم</option>
            </select>

            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
              <option value="day">ترتيب: اليوم</option>
              <option value="time">ترتيب: الوقت</option>
              <option value="grade">ترتيب: الصف</option>
            </select>

            <button onClick={exportToCSV} className="p-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition" title="تصدير إلى CSV">
              <Download size={20} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          {showFilters && (
            <div className="mt-4 pt-4 border-t-2 border-slate-200 dark:border-slate-700 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">الصف</label>
                <select value={filter.grade} onChange={(e) => setFilter({ ...filter, grade: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  <option value="">جميع الصفوف</option>
                  {grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">المجموعة</label>
                <select value={filter.group} onChange={(e) => setFilter({ ...filter, group: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  <option value="">جميع المجموعات</option>
                  {groups.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">اليوم</label>
                <select value={filter.day} onChange={(e) => setFilter({ ...filter, day: e.target.value })} className="w-full px-3 py-2 rounded-lg border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none transition">
                  <option value="">جميع الأيام</option>
                  {WEEKDAYS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>

              <button onClick={() => { setFilter({ grade: '', group: '', day: '' }); setSearchText(''); }} className="md:col-span-3 py-2 px-4 bg-slate-400 hover:bg-slate-500 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition">
                🔄 إعادة تعيين الفلاتر
              </button>
            </div>
          )}
        </div>

        {selectedSchedules.length > 0 && (
          <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-500 p-4 rounded-lg flex items-center justify-between">
            <span className="text-blue-700 dark:text-blue-300 font-bold">
              تم اختيار {selectedSchedules.length} جدول
            </span>
            <button onClick={deleteSelectedSchedules} disabled={isLoading} className="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition">
              <Trash2 size={18} />
              حذف المختارة
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md overflow-hidden">
          <div className="p-4 border-b-2 border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              الجداول {filteredAndSortedSchedules.length > 0 && `(${filteredAndSortedSchedules.length})`}
            </h2>
          </div>

          {filteredAndSortedSchedules.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400">
              <Calendar size={48} className="mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">لا توجد جداول</p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2 p-4">
              {filteredAndSortedSchedules.map(schedule => (
                <ScheduleCard
                  key={schedule.id}
                  schedule={schedule}
                  isSelected={selectedSchedules.includes(schedule.id)}
                  onSelect={() => {
                    setSelectedSchedules(prev =>
                      prev.includes(schedule.id) ? prev.filter(id => id !== schedule.id) : [...prev, schedule.id]
                    );
                  }}
                  onEdit={() => editSchedule(schedule)}
                  onDelete={() => deleteSchedule(schedule.id)}
                  onDuplicate={() => duplicateSchedule(schedule)}
                  isExpanded={expandedId === schedule.id}
                  onToggleExpand={() => setExpandedId(expandedId === schedule.id ? null : schedule.id)}
                  settings={settings}
                />
              ))}
            </div>
          ) : (
            <CalendarView data={calendarData} schedules={filteredAndSortedSchedules} onEdit={editSchedule} onDelete={deleteSchedule} onDuplicate={duplicateSchedule} settings={settings} />
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color = 'blue' }) {
  const colors = {
    blue: 'from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-900/30 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100',
    green: 'from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-900/30 border-green-200 dark:border-green-800 text-green-900 dark:text-green-100',
    purple: 'from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-900/30 border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-100',
    red: 'from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-900/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100',
    emerald: 'from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
  };
  return (
    <div className={`bg-gradient-to-br ${colors[color]} p-4 rounded-lg border-2`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium opacity-75">{title}</p>
          <p className="text-3xl font-bold">{value}</p>
        </div>
        <Icon size={40} className="opacity-30" />
      </div>
    </div>
  );
}

function ScheduleCard({ schedule, isSelected, onSelect, onEdit, onDelete, onDuplicate, isExpanded, onToggleExpand, settings }) {
  const dayName = WEEKDAYS.find(d => d.id === schedule.day)?.name;
  const gradeName = settings.grades?.find(g => g.id === schedule.grade)?.name || schedule.grade;
  const calculateDurationHelper = (start, end) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const minutes = (eh * 60 + em) - (sh * 60 + sm);
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}س ${mins}د` : `${mins}د`;
  };
  const duration = calculateDurationHelper(schedule.start, schedule.end);

  return (
    <div className={`border-2 rounded-lg overflow-hidden transition ${
      isSelected ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-500' : 'bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:border-blue-400'
    }`}>
      <div className="p-4">
        <div className="flex items-start gap-3">
          <input type="checkbox" checked={isSelected} onChange={onSelect} className="w-5 h-5 mt-1 cursor-pointer" />
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">
                  {gradeName} - {schedule.group}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  <strong>📅 {dayName}</strong> • <strong>🕐 {formatTime12H(schedule.start)}</strong> إلى <strong>{formatTime12H(schedule.end)}</strong> ({duration})
                </p>
              </div>
              <button onClick={onToggleExpand} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition">
                {isExpanded ? '▼' : '▶'}
              </button>
            </div>

            {isExpanded && (
              <div className="mt-4 pt-4 border-t-2 border-slate-200 dark:border-slate-600 space-y-2 text-sm">
                {schedule.maxStudents && <p><strong>👥 الحد الأقصى:</strong> {schedule.maxStudents} طالب</p>}
                {schedule.notes && <p><strong>📝 ملاحظات:</strong> {schedule.notes}</p>}
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 mt-4 pt-4 border-t-2 border-slate-200 dark:border-slate-600">
          <button onClick={onEdit} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition text-sm">
            <Edit size={16} />
            تعديل
          </button>
          <button onClick={onDuplicate} className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-3 rounded-lg flex items-center gap-2 transition">
            <Copy size={16} />
          </button>
          <button onClick={onDelete} className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-3 rounded-lg flex items-center gap-2 transition">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

function CalendarView({ data, schedules, onEdit, onDelete, onDuplicate, settings }) {
  return (
    <div className="p-4">
      <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
        {WEEKDAYS.map(day => (
          <div key={day.id} className="border-2 border-slate-200 dark:border-slate-600 rounded-lg p-3">
            <h3 className="font-bold text-center mb-3 text-slate-900 dark:text-white">{day.name}</h3>
            <div className="space-y-2">
              {(data[day.id] || []).map(schedule => (
                <div key={schedule.id} className="bg-blue-50 dark:bg-blue-900/20 p-2 rounded border-l-4 border-blue-500">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {settings.grades?.find(g => g.id === schedule.grade)?.name} - {schedule.group}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {formatTime12H(schedule.start)} - {formatTime12H(schedule.end)}
                  </p>
                  <div className="flex gap-1 mt-2">
                    <button onClick={() => onEdit(schedule)} className="flex-1 text-xs bg-blue-600 hover:bg-blue-700 text-white py-1 rounded">✏️</button>
                    <button onClick={() => onDelete(schedule.id)} className="flex-1 text-xs bg-red-600 hover:bg-red-700 text-white py-1 rounded">🗑️</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
