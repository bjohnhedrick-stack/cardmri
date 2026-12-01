import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  BUILDING_ROOM_NUMBERS,
  CAMPUS_BUILDINGS,
  CMDI_TIME_SLOTS,
  COLLEGE_PROGRAMS,
  type Course,
  getProgramShortLabel,
  parseBuildingFromRoom,
  parseRoomNumberFromRoom,
  parseScheduleEntries,
  WEEKDAYS,
  type Weekday,
} from '../types/portal';

interface WeeklyScheduleBoardProps {
  courses: Course[];
  title?: string;
  subtitle?: string;
  emptyDayLabel?: string;
}

interface DayBlockItem {
  course: Course;
  timeLabel: string;
}

interface DayBlock {
  startSlot: number;
  endSlot: number;
  items: DayBlockItem[];
}

type DayCellEntry = 'covered' | DayBlock;

function buildDayScheduleMap(
  courses: Course[]
): {
  grid: Record<Weekday, Map<number, DayCellEntry>>;
  unmapped: Course[];
} {
  const grid = {
    Monday: new Map<number, DayCellEntry>(),
    Tuesday: new Map<number, DayCellEntry>(),
    Wednesday: new Map<number, DayCellEntry>(),
    Thursday: new Map<number, DayCellEntry>(),
    Friday: new Map<number, DayCellEntry>(),
    Saturday: new Map<number, DayCellEntry>(),
    Sunday: new Map<number, DayCellEntry>(),
  } as Record<Weekday, Map<number, DayCellEntry>>;

  const unmappedSet = new Set<Course>();
  const courseEntriesMap = new Map<
    string,
    ReturnType<typeof parseScheduleEntries>
  >();

  for (const course of courses) {
    const entries = parseScheduleEntries(course.schedule);
    courseEntriesMap.set(course.id, entries);
    if (entries.length === 0) {
      unmappedSet.add(course);
    }
  }

  for (const day of WEEKDAYS) {
    const intervals: {
      startSlot: number;
      endSlot: number;
      course: Course;
      timeLabel: string;
    }[] = [];

    for (const course of courses) {
      const entries = courseEntriesMap.get(course.id) ?? [];
      for (const entry of entries) {
        if (entry.day === day) {
          intervals.push({
            startSlot: entry.startSlot,
            endSlot: entry.endSlot,
            course,
            timeLabel: entry.timeLabel,
          });
        }
      }
    }

    intervals.sort((a, b) => a.startSlot - b.startSlot || a.endSlot - b.endSlot);

    const merged: DayBlock[] = [];
    for (const item of intervals) {
      const last = merged[merged.length - 1];
      if (last && item.startSlot < last.endSlot) {
        last.endSlot = Math.max(last.endSlot, item.endSlot);
        last.items.push({ course: item.course, timeLabel: item.timeLabel });
      } else {
        merged.push({
          startSlot: item.startSlot,
          endSlot: item.endSlot,
          items: [{ course: item.course, timeLabel: item.timeLabel }],
        });
      }
    }

    for (const block of merged) {
      grid[day].set(block.startSlot, block);
      for (let s = block.startSlot + 1; s < block.endSlot; s++) {
        grid[day].set(s, 'covered');
      }
    }
  }

  return { grid, unmapped: Array.from(unmappedSet) };
}

export function WeeklyScheduleBoard({
  courses,
  title = 'Class Schedule',
  subtitle = 'Academic Term · Monday – Sunday Class Timetable',
}: WeeklyScheduleBoardProps) {
  const { profile } = useAuth();
  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  );

  const [programFilter, setProgramFilter] = useState<string>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [roomFilter, setRoomFilter] = useState<string>('all');

  const programOptions = useMemo(() => {
    const merged = new Set<string>(COLLEGE_PROGRAMS);
    for (const c of activeCourses) {
      if (c.department) merged.add(c.department);
    }
    return Array.from(merged);
  }, [activeCourses]);

  const filteredCourses = useMemo(() => {
    return activeCourses.filter((c) => {
      if (programFilter !== 'all' && c.department !== programFilter) {
        return false;
      }
      if (buildingFilter !== 'all') {
        if (!c.room || parseBuildingFromRoom(c.room) !== buildingFilter) {
          return false;
        }
      }
      if (roomFilter !== 'all') {
        if (!c.room || parseRoomNumberFromRoom(c.room) !== roomFilter) {
          return false;
        }
      }
      return true;
    });
  }, [activeCourses, programFilter, buildingFilter, roomFilter]);

  const { grid, unmapped } = useMemo(
    () => buildDayScheduleMap(filteredCourses),
    [filteredCourses]
  );

  const hasActiveFilters =
    programFilter !== 'all' || buildingFilter !== 'all' || roomFilter !== 'all';

  const bannerProgramLabel =
    programFilter === 'all'
      ? profile?.accountType === 'student' &&
        COLLEGE_PROGRAMS.includes(
          profile.department as (typeof COLLEGE_PROGRAMS)[number]
        )
        ? profile.department
        : 'All CMDI College Programs (BSCrim · BSIS · BSA · BSAIS · BSTM · BSE)'
      : programFilter;

  const locationSummary =
    buildingFilter !== 'all'
      ? roomFilter !== 'all'
        ? `${buildingFilter} · ${roomFilter}`
        : `${buildingFilter} · All 15 Rooms`
      : roomFilter !== 'all'
      ? `All 5 Buildings · ${roomFilter}`
      : '5 Campus Buildings · 75 Classrooms';

  return (
    <section className="portal-surface rounded-xl overflow-hidden">
      {/* Toolbar Controls */}
      <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="text-xs text-slate-600">
          Showing{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">
            {filteredCourses.length}
          </span>{' '}
          scheduled {filteredCourses.length === 1 ? 'class' : 'classes'}
          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-500">{locationSummary}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="schedule-program-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Program
            </label>
            <select
              id="schedule-program-filter"
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            >
              <option value="all">All College Programs</option>
              {programOptions.map((prog) => (
                <option key={prog} value={prog}>
                  {prog}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="schedule-building-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Building
            </label>
            <select
              id="schedule-building-filter"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            >
              <option value="all">All 5 Buildings</option>
              {CAMPUS_BUILDINGS.map((bldg) => (
                <option key={bldg} value={bldg}>
                  {bldg}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="schedule-room-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Room
            </label>
            <select
              id="schedule-room-filter"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
            >
              <option value="all">All 15 Rooms</option>
              {BUILDING_ROOM_NUMBERS.map((rm) => (
                <option key={rm} value={rm}>
                  {rm}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setProgramFilter('all');
                setBuildingFilter('all');
                setRoomFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Official CMDI Timetable Header */}
      <div className="pt-5 pb-4 px-6 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div>
            <p className="text-xs font-medium text-blue-800">
              CARD-MRI Development Institute, Inc. · Bay Campus
            </p>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 mt-0.5">
              {title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs font-semibold text-slate-800">
              Academic Year 2026–2027
            </p>
            <p className="font-mono-tabular text-[11px] text-slate-500 mt-0.5">
              7:00 AM – 7:30 PM
            </p>
          </div>
        </div>

        <div className="mt-3.5 bg-[#0B1426] text-white rounded-lg py-2.5 px-4 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
          <span>
            {bannerProgramLabel}
            {buildingFilter !== 'all' ? ` · ${buildingFilter}` : ''}
            {roomFilter !== 'all' ? ` · ${roomFilter}` : ''}
          </span>
          <span className="text-xs text-blue-200 font-normal">
            Weekly Timetable
          </span>
        </div>
      </div>

      {/* 30-Min Time-Slot Grid (Monday – Sunday) */}
      <div className="px-6 pb-6 overflow-x-auto">
        <table className="w-full min-w-[960px] table-fixed border-collapse border border-slate-200 rounded-lg overflow-hidden">
          <thead>
            <tr>
              <th className="w-24 bg-[#0B1426] text-slate-300 border border-slate-800 py-2.5 px-2 text-xs font-medium text-center">
                Time
              </th>
              {WEEKDAYS.map((day) => (
                <th
                  key={day}
                  className="bg-[#0B1426] text-white border border-slate-800 py-2.5 px-2 text-xs font-semibold text-center"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CMDI_TIME_SLOTS.map((slot) => (
              <tr key={slot.index}>
                <td className="bg-slate-50 text-slate-600 border border-slate-200/90 py-1 px-1.5 text-[11px] font-medium text-center whitespace-nowrap font-mono-tabular">
                  {slot.label}
                </td>

                {WEEKDAYS.map((day) => {
                  const entry = grid[day].get(slot.index);
                  if (entry === 'covered') {
                    return null;
                  }
                  if (!entry) {
                    return (
                      <td
                        key={`${day}_${slot.index}`}
                        className="bg-white border border-slate-200/70 h-6"
                      />
                    );
                  }

                  const span = entry.endSlot - entry.startSlot;
                  return (
                    <td
                      key={`${day}_${slot.index}`}
                      rowSpan={span}
                      className="bg-blue-50/55 border border-blue-200/90 p-2 text-center align-middle"
                    >
                      <div className="space-y-2 divide-y divide-blue-200/60">
                        {entry.items.map(({ course, timeLabel }, idx) => (
                          <div
                            key={`${day}_${course.id}_${idx}`}
                            className={idx > 0 ? 'pt-2' : ''}
                          >
                            <p className="font-mono-tabular text-[11px] font-semibold text-blue-900 leading-tight">
                              {course.code}
                            </p>
                            <p className="text-xs font-semibold text-slate-900 leading-snug mt-0.5">
                              {course.title}
                            </p>
                            <p className="text-[11px] text-slate-600 mt-1 leading-tight">
                              {getProgramShortLabel(course.department)} · {course.teacherName}
                            </p>
                            {course.room && (
                              <p className="text-[11px] font-medium text-blue-800 mt-0.5 leading-tight">
                                {course.room}
                              </p>
                            )}
                            <p className="text-[10px] text-slate-500 mt-0.5 leading-tight font-mono-tabular">
                              {timeLabel}
                            </p>
                          </div>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {unmapped.length > 0 && (
        <div className="px-6 pb-6">
          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-800 mb-2.5">
              Subjects with Custom Time Slots
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {unmapped.map((c) => (
                <div
                  key={c.id}
                  className="bg-slate-50/70 border border-slate-200 rounded-lg p-3 text-xs"
                >
                  <p className="font-semibold text-slate-900">
                    <span className="font-mono-tabular text-blue-800 mr-1.5">
                      {c.code}
                    </span>
                    {c.title}
                  </p>
                  <p className="text-slate-600 mt-1">
                    {getProgramShortLabel(c.department)} · {c.teacherName}
                    {c.room ? ` · ${c.room}` : ''}
                  </p>
                  <p className="font-mono-tabular text-[11px] text-slate-500 mt-1">
                    {c.schedule}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
