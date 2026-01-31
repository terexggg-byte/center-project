import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';

export default function useSchedules(db, appId, enabled = true) {
  const [schedulesMap, setSchedulesMap] = useState({});
  const [schedulesList, setSchedulesList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!db || !appId || !enabled) {
      setSchedulesMap({});
      setSchedulesList([]);
      setLoading(false);
      return;
    }

    const colRef = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
    const q = query(colRef, orderBy('gradeId'));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const map = {};
      list.forEach(item => {
        const key = `${item.gradeId || 'unknown'}_${item.group || 'default'}`;
        map[key] = item;
      });
      setSchedulesList(list);
      setSchedulesMap(map);
      setLoading(false);
    }, (err) => {
      console.error('schedules snapshot error', err);
      setSchedulesList([]);
      setSchedulesMap({});
      setLoading(false);
    });

    return () => unsub();
  }, [db, appId, enabled]);

  return { schedulesMap, schedulesList, loading };
}
