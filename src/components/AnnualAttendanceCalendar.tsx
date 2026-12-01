import { useMemo, useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus } from '../types/portal';

interface AnnualAttendanceCalendarProps {
  records: AttendanceRecord[];
  studentName?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

const AVAILABLE_YEARS = [2025, 2026, 2027] as const;

function resolveDayStatus(dayRecords: AttendanceRecord[]): AttendanceStatus | null {
  if (dayRecords.length === 0) return null;
  if (dayRecords.some((r) => r.status === 'present')) {
    if (dayRecords.every((r) => r.status === 'present')) return 'present';
    if (dayRecords.some((r) => r.status === 'absent')) return 'absent';
    if (dayRecords.some((r) => r.status === 'late')) return 'late';
    return 'present';
  }
  if (dayRecords.some((r) => r.status === 'absent')) return 'absent';
  if (dayRecords.some((r) => r.status === 'late')) return 'late';
  return 'excused';
}

function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AnnualAttendanceCalendar({
  records,
  studentName,
}: AnnualAttendanceCalendarProps) {
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, { id: string; code: string; title: string }>();
    for (const r of records) {
      if (!map.has(r.courseId)) {
        map.set(r.courseId, {
          id: r.courseId,
          code: r.courseCode,
          title: r.courseTitle,
        });
      }
    }
    return Array.from(map.values());
  }, [records]);

  const filteredRecords = useMemo(() => {
    const yearPrefix = `${selectedYear}-`;
    return records.filter((r) => {
      if (!r.date.startsWith(yearPrefix)) return false;
      if (courseFilter !== 'all' && r.courseId !== courseFilter) return false;
      return true;
    });
  }, [records, selectedYear, courseFilter]);

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const r of filteredRecords) {
      const list = map.get(r.date) || [];
      list.push(r);
      map.set(r.date, list);
    }
    return map;
  }, [filteredRecords]);

  const summary = useMemo(() => {
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;
    for (const r of filteredRecords) {
      if (r.status === 'present') present += 1;
      else if (r.status === 'late') late += 1;
      else if (r.status === 'excused') excused += 1;
      else if (r.status === 'absent') absent += 1;
    }
    const total = filteredRecords.length;
    const ratePct =
      total > 0
        ? Math.round(((present + excused + late * 0.75) / total) * 100)
        : 100;
    return { present, late, excused, absent, total, ratePct };
  }, [filteredRecords]);

  const selectedDayRecords = useMemo(() => {
    if (!selectedDate) return [];
    return recordsByDate.get(selectedDate) || [];
  }, [selectedDate, recordsByDate]);

  return (
    <section className="portal-surface rounded-xl overflow-hidden">
      {/* Header & Controls */}
      <div className="px-6 py-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Annual Attendance Calendar
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {studentName ? `${studentName} · ` : ''}
              January – December {selectedYear} · Select a highlighted date to inspect class logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter attendance by subject"
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setSelectedDate(null);
            }}
            className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
          >
            <option value="all">All Subjects</option>
            {subjectOptions.map((subj) => (
              <option key={subj.id} value={subj.id}>
                {subj.code} · {subj.title}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Select attendance year"
            className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200/80 rounded-lg"
          >
            {AVAILABLE_YEARS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedYear(yr);
                  setSelectedDate(null);
                }}
                className={`px-2.5 py-1.5 text-xs font-mono-tabular font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedYear === yr
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Attendance Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-200/80 bg-slate-50/50 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="px-6 py-3.5">
          <p className="text-[11px] font-medium text-slate-500">Attendance Rate</p>
          <p className="font-mono-tabular text-lg font-semibold text-slate-900 mt-0.5">
            {summary.total > 0 ? `${summary.ratePct}%` : '—'}
          </p>
        </div>
        <div className="px-6 py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-emerald-600 shrink-0" />
            <p className="text-[11px] font-medium text-slate-600">Present</p>
          </div>
          <p className="font-mono-tabular text-lg font-semibold text-emerald-700 mt-0.5">
            {summary.present}
          </p>
        </div>
        <div className="px-6 py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-amber-500 shrink-0" />
            <p className="text-[11px] font-medium text-slate-600">Late</p>
          </div>
          <p className="font-mono-tabular text-lg font-semibold text-amber-700 mt-0.5">
            {summary.late}
          </p>
        </div>
        <div className="px-6 py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-sky-600 shrink-0" />
            <p className="text-[11px] font-medium text-slate-600">Excused</p>
          </div>
          <p className="font-mono-tabular text-lg font-semibold text-sky-700 mt-0.5">
            {summary.excused}
          </p>
        </div>
        <div className="px-6 py-3.5 col-span-2 sm:col-span-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-rose-600 shrink-0" />
            <p className="text-[11px] font-medium text-slate-600">Absent</p>
          </div>
          <p className="font-mono-tabular text-lg font-semibold text-rose-700 mt-0.5">
            {summary.absent}
          </p>
        </div>
      </div>

      {/* Selected Date Detail Strip */}
      {selectedDate && (
        <div className="px-6 py-3 bg-blue-50/50 border-b border-blue-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">
              {formatReadableDate(selectedDate)}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            {selectedDayRecords.length === 0 ? (
              <span className="text-slate-500">No attendance logged for this date</span>
            ) : (
              selectedDayRecords.map((rec, idx) => (
                <span key={rec.id} className="inline-flex items-center gap-1.5 text-slate-700">
                  {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
                  <span className="font-mono-tabular font-medium text-slate-900">
                    {rec.courseCode}
                  </span>
                  <span
                    className={`font-medium capitalize ${
                      rec.status === 'present'
                        ? 'text-emerald-700'
                        : rec.status === 'late'
                        ? 'text-amber-700'
                        : rec.status === 'excused'
                        ? 'text-sky-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {rec.status}
                  </span>
                </span>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* 12-Month Grid (Jan - Dec) */}
      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {MONTH_NAMES.map((monthName, monthIndex) => {
          const daysInMonth = new Date(selectedYear, monthIndex + 1, 0).getDate();
          const firstDayOfWeek = new Date(selectedYear, monthIndex, 1).getDay();
          const monthPrefix = `${selectedYear}-${String(monthIndex + 1).padStart(2, '0')}-`;

          let monthPresentDays = 0;
          let monthSessionDays = 0;
          for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${monthPrefix}${String(d).padStart(2, '0')}`;
            const dayRecs = recordsByDate.get(iso) || [];
            if (dayRecs.length > 0) monthSessionDays += 1;
            if (resolveDayStatus(dayRecs) === 'present') {
              monthPresentDays += 1;
            }
          }

          return (
            <div
              key={monthName}
              className="border border-slate-200/80 rounded-xl p-4 bg-white"
            >
              <div className="flex items-baseline justify-between mb-3 pb-2 border-b border-slate-100">
                <h3 className="font-display text-xs font-semibold text-slate-900">
                  {monthName}
                </h3>
                <span className="font-mono-tabular text-[11px] font-medium text-slate-500">
                  {monthSessionDays > 0 ? (
                    <span className="text-emerald-700">{monthPresentDays} present</span>
                  ) : (
                    'No logs'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
                {DAY_HEADERS.map((dh) => (
                  <span
                    key={`${monthName}_${dh}`}
                    className="text-[10px] font-medium text-slate-400"
                  >
                    {dh}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                  <span key={`${monthName}_pad_${idx}`} className="h-7" />
                ))}
                {Array.from({ length: daysInMonth }, (_, idx) => {
                  const dayNum = idx + 1;
                  const isoDate = `${monthPrefix}${String(dayNum).padStart(2, '0')}`;
                  const dayRecs = recordsByDate.get(isoDate) || [];
                  const dayStatus = resolveDayStatus(dayRecs);
                  const isSelected = selectedDate === isoDate;

                  const tooltip =
                    dayRecs.length > 0
                      ? `${isoDate}: ${dayRecs
                          .map((r) => `${r.courseCode} (${r.status})`)
                          .join(', ')}`
                      : isoDate;

                  const cellClass =
                    dayStatus === 'present'
                      ? 'bg-emerald-600 text-white font-semibold hover:bg-emerald-700'
                      : dayStatus === 'late'
                      ? 'bg-amber-500 text-white font-semibold hover:bg-amber-600'
                      : dayStatus === 'excused'
                      ? 'bg-sky-600 text-white font-semibold hover:bg-sky-700'
                      : dayStatus === 'absent'
                      ? 'bg-rose-600 text-white font-semibold hover:bg-rose-700'
                      : 'text-slate-600 bg-slate-100/65 hover:bg-slate-200/70';

                  return (
                    <button
                      key={isoDate}
                      type="button"
                      onClick={() =>
                        setSelectedDate((prev) => (prev === isoDate ? null : isoDate))
                      }
                      title={tooltip}
                      aria-label={tooltip}
                      aria-pressed={isSelected}
                      className={`h-7 w-full flex items-center justify-center rounded-md text-[11px] font-mono-tabular transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 ${cellClass} ${
                        isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
