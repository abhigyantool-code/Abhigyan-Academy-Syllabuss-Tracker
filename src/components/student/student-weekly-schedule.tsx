'use client';

import React, { useMemo, useState } from 'react';
import { Calendar, Clock, CheckCircle2 } from 'lucide-react';

export interface StudentScheduleSlot {
  id: string;
  course_id?: string;
  subject_id?: string;
  topic_id?: string;
  course_name: string;
  course_code: string;
  batch: string;
  subject_name: string;
  teacher_name: string;
  topic_name: string;
  day_of_week: number;
  specific_date: string;
  start_time: string;
  end_time: string;
  status: string;
  is_completed: boolean;
}

interface StudentWeeklyScheduleProps {
  today: string;
  slots: StudentScheduleSlot[];
  onMarkTaught?: (slot: StudentScheduleSlot) => Promise<void>;
}

const WEEK_DAYS = [
  { dow: 1, label: 'Mon' },
  { dow: 2, label: 'Tue' },
  { dow: 3, label: 'Wed' },
  { dow: 4, label: 'Thu' },
  { dow: 5, label: 'Fri' },
  { dow: 6, label: 'Sat' },
];

export function StudentWeeklySchedule({ today, slots, onMarkTaught }: StudentWeeklyScheduleProps) {
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const todayDow = useMemo(() => {
    const d = new Date(`${today}T12:00:00+05:30`);
    const dow = d.getUTCDay();
    return dow === 0 ? 1 : dow;
  }, [today]);

  const [selectedDow, setSelectedDow] = useState<number>(todayDow);

  // Compute IST dates for Mon..Sat of current week
  const weekDates = useMemo(() => {
    const base = new Date(`${today}T12:00:00+05:30`);
    const currentDow = base.getUTCDay() === 0 ? 7 : base.getUTCDay();
    const monday = new Date(base.getTime() - (currentDow - 1) * 86400000);
    return WEEK_DAYS.map((wd) => {
      const dt = new Date(monday.getTime() + (wd.dow - 1) * 86400000);
      const dateStr = dt.toISOString().slice(0, 10);
      return { ...wd, date: dateStr };
    });
  }, [today]);

  const selectedDayInfo = weekDates.find((w) => w.dow === selectedDow) || weekDates[0];

  const daySlots = useMemo(() => {
    return slots
      .filter((s) => {
        if (s.specific_date) return s.specific_date === selectedDayInfo.date;
        return s.day_of_week === selectedDow;
      })
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [slots, selectedDow, selectedDayInfo.date]);

  return (
    <section className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-400" />
          <h2 className="text-sm font-bold text-white">
            Weekly Class Schedule ({selectedDayInfo.label} • {selectedDayInfo.date})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {weekDates.map((wd) => {
            const hasSat = wd.dow !== 6 || slots.some((s) => s.day_of_week === 6 || s.specific_date === wd.date);
            if (!hasSat) return null;
            const isSelected = wd.dow === selectedDow;
            return (
              <button
                key={wd.dow}
                type="button"
                onClick={() => setSelectedDow(wd.dow)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-indigo-600 text-white'
                    : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {wd.label} ({wd.date.slice(5)})
              </button>
            );
          })}
        </div>
      </div>

      {daySlots.length === 0 ? (
        <div className="py-6 text-center text-xs text-zinc-500 bg-zinc-950/60 border border-zinc-800/80 rounded-xl">
          No classes scheduled for this day.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {daySlots.map((slot) => (
            <div
              key={slot.id}
              className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3.5 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">{slot.subject_name}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                    {slot.course_code}{slot.batch ? ` • ${slot.batch}` : ''}
                  </span>
                </div>
                <p className="text-xs text-zinc-300">{slot.topic_name || 'Scheduled Class'}</p>
                <p className="text-[11px] text-zinc-500">Faculty: {slot.teacher_name || 'Assigned Faculty'}</p>
              </div>
              <div className="text-right shrink-0 space-y-1">
                <div className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-300">
                  <Clock className="w-3 h-3 text-indigo-400" />
                  <span>{slot.start_time} – {slot.end_time}</span>
                </div>
                <div>
                  {slot.is_completed ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      <CheckCircle2 className="w-3 h-3" /> Completed
                    </span>
                  ) : onMarkTaught && selectedDayInfo.date <= today ? (
                    <button
                      type="button"
                      disabled={busySlotId === slot.id}
                      onClick={async () => {
                        setBusySlotId(slot.id);
                        try {
                          await onMarkTaught(slot);
                        } finally {
                          setBusySlotId(null);
                        }
                      }}
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                    >
                      {busySlotId === slot.id ? 'Saving...' : 'Mark Taught'}
                    </button>
                  ) : (
                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Scheduled
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
