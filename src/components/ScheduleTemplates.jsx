import React, { useState, useCallback } from 'react';
import { Plus, Trash2, Copy, Settings, AlertCircle, CheckCircle } from 'lucide-react';
import { formatTime12H } from '../utils/scheduleUtils';
import { collection, addDoc, deleteDoc, doc, writeBatch } from 'firebase/firestore';

/**
 * مكون ScheduleTemplates
 * يسمح بإنشاء وإعادة استخدام قوالب جداول متكررة
 */
export default function ScheduleTemplates({ db, appId, settings, onTemplateApply = () => {} }) {
  const [templates, setTemplates] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [template, setTemplate] = useState({
    name: '',
    description: '',
    grade: '',
    group: '',
    days: [],
    start: '14:00',
    end: '15:30',
    notes: '',
    maxStudents: null
  });
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const saveTemplate = () => {
    if (!template.name.trim()) {
      showToast('اسم القالب مطلوب', 'error');
      return;
    }
    if (template.days.length === 0) {
      showToast('اختر يوماً واحداً على الأقل', 'error');
      return;
    }

    const newTemplate = {
      ...template,
      id: Date.now().toString(),
      createdAt: new Date()
    };

    setTemplates([...templates, newTemplate]);
    showToast('تم حفظ القالب بنجاح');
    resetForm();
  };

  const deleteTemplate = (id) => {
    if (!confirm('حذف القالب؟')) return;
    setTemplates(templates.filter(t => t.id !== id));
    showToast('تم حذف القالب');
  };

  const applyTemplate = async () => {
    if (!template.grade || !template.group || template.days.length === 0) {
      showToast('ملء جميع الحقول المطلوبة', 'error');
      return;
    }

    try {
      const batch = writeBatch(db);
      const col = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');

      template.days.forEach(day => {
        const docRef = doc(col);
        batch.set(docRef, {
          grade: template.grade,
          group: template.group,
          day: Number(day),
          start: template.start,
          end: template.end,
          notes: template.notes || '',
          maxStudents: template.maxStudents || null,
          createdAt: new Date(),
          updatedAt: new Date()
        });
      });

      await batch.commit();
      showToast(`تم تطبيق القالب على ${template.days.length} أيام`);
      onTemplateApply();
      resetForm();
    } catch (e) {
      showToast('خطأ في التطبيق', 'error');
      console.error(e);
    }
  };

  const duplicateTemplate = (t) => {
    setTemplate({
      ...t,
      name: `${t.name} (نسخة)`
    });
    setShowForm(true);
  };

  const resetForm = () => {
    setTemplate({
      name: '',
      description: '',
      grade: '',
      group: '',
      days: [],
      start: '14:00',
      end: '15:30',
      notes: '',
      maxStudents: null
    });
    setShowForm(false);
  };

  const toggleDay = (dayId) => {
    if (template.days.includes(dayId)) {
      setTemplate({
        ...template,
        days: template.days.filter(d => d !== dayId)
      });
    } else {
      setTemplate({
        ...template,
        days: [...template.days, dayId]
      });
    }
  };

  const weekdays = [
    { id: 0, name: 'الأحد' },
    { id: 1, name: 'الاثنين' },
    { id: 2, name: 'الثلاثاء' },
    { id: 3, name: 'الأربعاء' },
    { id: 4, name: 'الخميس' },
    { id: 5, name: 'الجمعة' },
    { id: 6, name: 'السبت' }
  ];

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-gray-200 dark:border-slate-700 space-y-4">
      {/* Toast */}
      {toast && (
        <div className={`p-3 rounded-lg flex items-center gap-2 ${
          toast.type === 'success'
            ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'
            : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300'
        }`}>
          {toast.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          {toast.message}
        </div>
      )}

      <div className="flex items-center justify-between">
        <h3 className="font-bold text-lg flex items-center gap-2">
          <Settings size={20} className="text-blue-600" />
          القوالب والأنماط
        </h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors text-sm font-medium"
        >
          <Plus size={16} />
          قالب جديد
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="border-t border-gray-200 dark:border-slate-700 pt-4 space-y-3">
          <input
            type="text"
            placeholder="اسم القالب (مثال: حصص الفيزياء)"
            value={template.name}
            onChange={e => setTemplate({ ...template, name: e.target.value })}
            className="w-full p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
          />

          <textarea
            placeholder="وصف القالب (اختياري)"
            value={template.description}
            onChange={e => setTemplate({ ...template, description: e.target.value })}
            className="w-full p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
            rows="2"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={template.grade}
              onChange={e => setTemplate({ ...template, grade: e.target.value })}
              className="p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
            >
              <option value="">الصف</option>
              {settings.grades?.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>

            <select
              value={template.group}
              onChange={e => setTemplate({ ...template, group: e.target.value })}
              className="p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
            >
              <option value="">المجموعة</option>
              {settings.groups?.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2 text-gray-700 dark:text-gray-300">الأيام</label>
            <div className="grid grid-cols-4 gap-2">
              {weekdays.map(day => (
                <button
                  key={day.id}
                  onClick={() => toggleDay(day.id)}
                  className={`p-2 rounded text-sm font-bold transition-colors ${
                    template.days.includes(day.id)
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {day.name.substring(0, 2)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1 text-gray-600 dark:text-gray-400">البداية</label>
              <input
                type="time"
                value={template.start}
                onChange={e => setTemplate({ ...template, start: e.target.value })}
                className="w-full p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-gray-600 dark:text-gray-400">النهاية</label>
              <input
                type="time"
                value={template.end}
                onChange={e => setTemplate({ ...template, end: e.target.value })}
                className="w-full p-2 rounded-lg bg-gray-100 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={saveTemplate}
              className="flex-1 bg-green-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-green-700 transition-colors"
            >
              حفظ القالب
            </button>
            <button
              onClick={resetForm}
              className="flex-1 bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg font-bold hover:bg-gray-300 dark:hover:bg-slate-700 transition-colors"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Templates list */}
      {templates.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-bold text-gray-700 dark:text-gray-300">القوالب المحفوظة ({templates.length})</h4>
          {templates.map(t => (
            <div key={t.id} className="bg-gray-50 dark:bg-slate-800 p-3 rounded-lg border border-gray-200 dark:border-slate-700">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <h5 className="font-bold text-gray-900 dark:text-white">{t.name}</h5>
                  {t.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t.description}</p>
                  )}
                  <div className="flex gap-2 mt-2 text-xs text-gray-500 flex-wrap">
                    <span>📅 {t.days.length} أيام</span>
                    <span>⏰ {formatTime12H(t.start)} - {formatTime12H(t.end)}</span>
                    {t.notes && <span>📝 {t.notes}</span>}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => duplicateTemplate(t)}
                    className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                    title="نسخ"
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    onClick={() => deleteTemplate(t.id)}
                    className="p-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
                    title="حذف"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {templates.length === 0 && !showForm && (
        <div className="text-center text-gray-500 dark:text-gray-400 py-4">
          لا توجد قوالب محفوظة حالياً
        </div>
      )}
    </div>
  );
}
