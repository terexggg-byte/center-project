export function formatStudentSchedule(student, schedulesMap = {}, settings = {}) {
  if (!student) return '-';
  const key = `${student.grade || 'unknown'}_${student.group || 'default'}`;
  const sched = schedulesMap?.[key];
  if (!sched) return '-';
  const dayNames = ['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
  return `${dayNames[sched.dayOfWeek || 0] || ''} ${sched.startTime || ''}-${sched.endTime || ''}`;
}
