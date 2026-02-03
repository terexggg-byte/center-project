import React, { useEffect, useState } from 'react';

export default function ScheduleValidator({ db, appId, students }) {
  const [diagnostics, setDiagnostics] = useState({});

  useEffect(() => {
    // Update diagnostics every second
    const interval = setInterval(() => {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const timeInMinutes = hours * 60 + minutes;

      const allSchedules = window._schedulesCache || [];
      
      const report = {
        timestamp: now.toLocaleTimeString('ar-EG'),
        dayOfWeek,
        dayName: ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'][dayOfWeek],
        time: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
        timeWith12H: `${String(hours % 12 || 12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'مساءً' : 'صباحاً'}`,
        timeInMinutes,
        totalSchedules: allSchedules.length,
        schedulesForToday: allSchedules.filter(s => Number(s.day) === Number(dayOfWeek)).length,
        studentsByGradeGroup: {},
      };

      // Group students by grade and group
      students.forEach(s => {
        const key = `${s.grade}-${s.group}`;
        if (!report.studentsByGradeGroup[key]) {
          report.studentsByGradeGroup[key] = [];
        }
        report.studentsByGradeGroup[key].push(s.name);
      });

      // Check which grade/group has schedules and if they're active
      Object.keys(report.studentsByGradeGroup).forEach(key => {
        const [grade, group] = key.split('-');
        const schedulesForThisGroup = allSchedules.filter(s => 
          String(s.grade) === String(grade) && 
          String(s.group) === String(group) &&
          Number(s.day) === Number(dayOfWeek)
        );

        let isActive = false;
        schedulesForThisGroup.forEach(s => {
          const [sh, sm] = (s.start || '00:00').split(':').map(Number);
          const [eh, em] = (s.end || '23:59').split(':').map(Number);
          const startMin = sh * 60 + sm;
          const endMin = eh * 60 + em;
          if (timeInMinutes >= startMin && timeInMinutes <= endMin) {
            isActive = true;
          }
        });

        report.studentsByGradeGroup[key] = {
          students: report.studentsByGradeGroup[key],
          schedules: schedulesForThisGroup,
          isActive,
        };
      });

      setDiagnostics(report);
    }, 1000);

    return () => clearInterval(interval);
  }, [students]);

  return (
    <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
      <h3 className="font-bold text-lg">🔍 أداة تشخيص الجداول والحضور</h3>
      
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="bg-white dark:bg-slate-900 p-2 rounded">
          <div className="text-gray-500 dark:text-gray-400">الوقت الحالي</div>
          <div className="font-bold text-lg">{diagnostics.time}</div>
          <div className="text-xs text-gray-500">{diagnostics.timeWith12H}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-2 rounded">
          <div className="text-gray-500 dark:text-gray-400">اليوم</div>
          <div className="font-bold">{diagnostics.dayName}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-2 rounded">
          <div className="text-gray-500 dark:text-gray-400">إجمالي الجداول</div>
          <div className="font-bold text-lg">{diagnostics.totalSchedules || 0}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-2 rounded">
          <div className="text-gray-500 dark:text-gray-400">جداول اليوم</div>
          <div className="font-bold text-lg">{diagnostics.schedulesForToday || 0}</div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <h4 className="font-semibold">حالة الفصول والمجموعات:</h4>
        <div className="max-h-96 overflow-y-auto space-y-2">
          {Object.entries(diagnostics.studentsByGradeGroup || {}).map(([key, data]) => (
            <div 
              key={key} 
              className={`p-2 rounded border text-sm ${
                data.isActive 
                  ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700' 
                  : 'bg-gray-50 dark:bg-slate-700/50 border-gray-300 dark:border-slate-600'
              }`}
            >
              <div className="flex justify-between items-center">
                <div className="font-semibold">
                  صف {key.split('-')[0]} - مجـ {key.split('-')[1]}
                  {data.isActive && <span className="ml-2 inline-block w-2 h-2 bg-green-500 rounded-full"></span>}
                </div>
                <span className="text-xs">{data.students.length} طالب</span>
              </div>
              <div className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                {data.schedules.length === 0 ? (
                  <span>❌ لا توجد جداول</span>
                ) : (
                  data.schedules.map((s, i) => {
                    const [sh, sm] = (s.start || '00:00').split(':').map(x => parseInt(x) || 0);
                    const [eh, em] = (s.end || '23:59').split(':').map(x => parseInt(x) || 0);
                    const startPeriod = sh >= 12 ? 'مساءً' : 'صباحاً';
                    const endPeriod = eh >= 12 ? 'مساءً' : 'صباحاً';
                    const sh12 = sh % 12 || 12;
                    const eh12 = eh % 12 || 12;
                    const displayStart = `${String(sh12).padStart(2, '0')}:${String(sm).padStart(2, '0')} ${startPeriod}`;
                    const displayEnd = `${String(eh12).padStart(2, '0')}:${String(em).padStart(2, '0')} ${endPeriod}`;
                    return (
                      <div key={i}>
                        {displayStart} - {displayEnd}
                        {data.isActive && ' ✓ حالي'}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-2 rounded text-xs text-blue-800 dark:text-blue-300">
        <strong>ملاحظة:</strong> هذه الأداة تتحدث كل ثانية. استخدمها للتحقق من أن الجداول تُحمّل بشكل صحيح وأن الأوقات تُقارن بشكل صحيح.
      </div>
    </div>
  );
}
