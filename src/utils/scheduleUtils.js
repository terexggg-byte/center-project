export const scheduleKey = (gradeId, group) => `${gradeId || 'unknown'}_${group || 'default'}`;

export function formatTime(hm) {
  if (!hm) return '';
  // expect 'HH:MM' or Date
  if (typeof hm === 'string') return hm;
  const d = new Date(hm);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

// dayOfWeek: 0 (Sunday) .. 6 (Saturday)
export function nextSessionDate(dayOfWeek, startTime) {
  if (typeof dayOfWeek !== 'number') return null;
  const now = new Date();
  const today = now.getDay();
  let delta = (dayOfWeek - today + 7) % 7;
  // if session is today but time already passed, move to next week
  if (delta === 0 && typeof startTime === 'string') {
    const [h, m] = startTime.split(':').map(Number);
    if (!isNaN(h)) {
      const sess = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m || 0, 0);
      if (sess <= now) delta = 7;
    }
  }
  const target = new Date(now);
  target.setDate(now.getDate() + delta);
  if (typeof startTime === 'string') {
    const [h, m] = startTime.split(':').map(Number);
    if (!isNaN(h)) target.setHours(h, m || 0, 0, 0);
  }
  return target;
}
