import React, { useState, useMemo } from 'react';
import { Clock, Plus, Edit3, Trash2, MapPin, User, Check, X } from 'lucide-react';
import { useTasks } from '../../context/TaskContext';
import { DayOfWeek, TimetableSlot } from '../../types';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SLOT_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#f97316'];

export const AdminTimetableTab: React.FC = () => {
  const {
    subjects,
    timetableSlots,
    addTimetableSlot,
    updateTimetableSlot,
    deleteTimetableSlot
  } = useTasks();

  const [dayFilter, setDayFilter] = useState<'ALL' | DayOfWeek>('ALL');

  // Add slot state
  const [day, setDay] = useState<DayOfWeek>('Monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id || '');
  const [subjectName, setSubjectName] = useState(subjects[0]?.name || '');
  const [professor, setProfessor] = useState(subjects[0]?.professor || subjects[0]?.teacherName || '');
  const [room, setRoom] = useState('');
  const [type, setType] = useState<TimetableSlot['type']>('lecture');
  const [color, setColor] = useState(subjects[0]?.color || '#3b82f6');

  // Edit slot state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDay, setEditDay] = useState<DayOfWeek>('Monday');
  const [editStartTime, setEditStartTime] = useState('09:00');
  const [editEndTime, setEditEndTime] = useState('10:00');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editProfessor, setEditProfessor] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editType, setEditType] = useState<TimetableSlot['type']>('lecture');
  const [editColor, setEditColor] = useState('#3b82f6');

  const handleSubjectPick = (subId: string) => {
    setSelectedSubjectId(subId);
    const sub = subjects.find(s => s.id === subId);
    if (sub) {
      setSubjectName(sub.name);
      setProfessor(sub.professor || sub.teacherName || '');
      setColor(sub.color || '#3b82f6');
    }
  };

  const handleEditSubjectPick = (subId: string) => {
    setEditSubjectId(subId);
    const sub = subjects.find(s => s.id === subId);
    if (sub) {
      setEditSubjectName(sub.name);
      setEditProfessor(sub.professor || sub.teacherName || '');
      setEditColor(sub.color || '#3b82f6');
    }
  };

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    const sub = subjects.find(s => s.id === selectedSubjectId);

    addTimetableSlot({
      day,
      startTime,
      endTime,
      subjectId: selectedSubjectId || undefined,
      subjectCode: sub?.code || 'CLASS',
      subjectName: subjectName.trim(),
      room: room.trim(),
      professor: professor.trim(),
      type,
      color
    });

    setRoom('');
  };

  const startEdit = (slot: TimetableSlot) => {
    setEditingId(slot.id);
    setEditDay(slot.day);
    setEditStartTime(slot.startTime);
    setEditEndTime(slot.endTime);
    setEditSubjectId(slot.subjectId || '');
    setEditSubjectName(slot.subjectName);
    setEditProfessor(slot.professor || '');
    setEditRoom(slot.room || '');
    setEditType(slot.type || 'lecture');
    setEditColor(slot.color || '#3b82f6');
  };

  const handleSaveEdit = (id: string) => {
    if (!editSubjectName.trim()) return;
    const sub = subjects.find(s => s.id === editSubjectId);
    updateTimetableSlot(id, {
      day: editDay,
      startTime: editStartTime,
      endTime: editEndTime,
      subjectId: editSubjectId || undefined,
      subjectCode: sub?.code || 'CLASS',
      subjectName: editSubjectName.trim(),
      professor: editProfessor.trim(),
      room: editRoom.trim(),
      type: editType,
      color: editColor
    });
    setEditingId(null);
  };

  const visibleSlots = useMemo(() => {
    const dayIndex = (d: DayOfWeek) => DAYS.indexOf(d);
    return timetableSlots
      .filter(s => dayFilter === 'ALL' || s.day === dayFilter)
      .sort((a, b) => {
        const diff = dayIndex(a.day) - dayIndex(b.day);
        if (diff !== 0) return diff;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [timetableSlots, dayFilter]);

  return (
    <div className="space-y-5 text-xs">
      {/* Add Timetable Slot Form */}
      <form onSubmit={handleAddSlot} className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h4 className="font-bold text-[var(--text-main)]">Add Timetable Slot</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={day}
            onChange={e => setDay(e.target.value as DayOfWeek)}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold text-[var(--text-main)] focus:outline-none"
          >
            {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <input
            type="time"
            required
            value={startTime}
            onChange={e => setStartTime(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] font-mono text-[var(--text-main)] focus:outline-none"
          />

          <input
            type="time"
            required
            value={endTime}
            onChange={e => setEndTime(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] font-mono text-[var(--text-main)] focus:outline-none"
          />

          <select
            value={type}
            onChange={e => setType(e.target.value as TimetableSlot['type'])}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold text-[var(--text-main)] focus:outline-none"
          >
            <option value="lecture">Lecture</option>
            <option value="lab">Lab Session</option>
            <option value="tutorial">Tutorial</option>
            <option value="seminar">Seminar</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            value={selectedSubjectId}
            onChange={e => handleSubjectPick(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold text-[var(--text-main)] focus:outline-none"
          >
            <option value="">Custom Subject</option>
            {subjects.map(s => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </select>

          <input
            type="text"
            required
            value={subjectName}
            onChange={e => setSubjectName(e.target.value)}
            placeholder="Class / Subject name"
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={professor}
            onChange={e => setProfessor(e.target.value)}
            placeholder="Professor / Instructor"
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)] focus:outline-none"
          />
          <input
            type="text"
            value={room}
            onChange={e => setRoom(e.target.value)}
            placeholder="Room / Lab"
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {SLOT_COLORS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-5 h-5 rounded-full cursor-pointer ${
                  color === c ? 'ring-2 ring-indigo-500 ring-offset-1 scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl gradient-brand-bg text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Slot</span>
          </button>
        </div>
      </form>

      {/* Day Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setDayFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
            dayFilter === 'ALL'
              ? 'gradient-brand-bg text-white'
              : 'bg-[var(--bg-card-subtle)] text-[var(--text-muted)]'
          }`}
        >
          All Days ({timetableSlots.length})
        </button>
        {DAYS.map(d => (
          <button
            key={d}
            type="button"
            onClick={() => setDayFilter(d)}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              dayFilter === d
                ? 'gradient-brand-bg text-white'
                : 'bg-[var(--bg-card-subtle)] text-[var(--text-muted)]'
            }`}
          >
            {d.slice(0, 3)}
          </button>
        ))}
      </div>

      {/* Timetable Slot List */}
      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
        {visibleSlots.length === 0 ? (
          <div className="p-6 text-center rounded-2xl border border-dashed border-[var(--border-subtle)] text-[var(--text-muted)]">
            No timetable slots scheduled for this selection.
          </div>
        ) : (
          visibleSlots.map(slot => {
            const isEditing = editingId === slot.id;

            return (
              <div
                key={slot.id}
                className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-2.5"
              >
                {!isEditing ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: slot.color || '#3b82f6' }}
                        />
                        <span className="font-bold text-[var(--text-main)]">{slot.day}</span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                          {slot.startTime} - {slot.endTime}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[var(--bg-card-subtle)] text-[var(--text-muted)]">
                          {slot.type}
                        </span>
                      </div>

                      <p className="font-bold text-sm text-[var(--text-main)]">
                        {slot.subjectCode ? `${slot.subjectCode} — ` : ''}{slot.subjectName}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                        {slot.professor && (
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3" /> {slot.professor}
                          </span>
                        )}
                        {slot.room && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {slot.room}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => startEdit(slot)}
                        className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-indigo-500 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Remove "${slot.subjectName}" on ${slot.day} (${slot.startTime}-${slot.endTime})?`)) {
                            deleteTimetableSlot(slot.id);
                          }
                        }}
                        className="p-1.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                        title="Delete Slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <select
                        value={editDay}
                        onChange={e => setEditDay(e.target.value as DayOfWeek)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      >
                        {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <input
                        type="time"
                        value={editStartTime}
                        onChange={e => setEditStartTime(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] font-mono"
                      />
                      <input
                        type="time"
                        value={editEndTime}
                        onChange={e => setEditEndTime(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] font-mono"
                      />
                      <select
                        value={editType}
                        onChange={e => setEditType(e.target.value as TimetableSlot['type'])}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      >
                        <option value="lecture">Lecture</option>
                        <option value="lab">Lab</option>
                        <option value="tutorial">Tutorial</option>
                        <option value="seminar">Seminar</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={editSubjectId}
                        onChange={e => handleEditSubjectPick(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      >
                        <option value="">Custom Subject</option>
                        {subjects.map(s => (
                          <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editSubjectName}
                        onChange={e => setEditSubjectName(e.target.value)}
                        placeholder="Class name"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editProfessor}
                        onChange={e => setEditProfessor(e.target.value)}
                        placeholder="Professor"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      />
                      <input
                        type="text"
                        value={editRoom}
                        onChange={e => setEditRoom(e.target.value)}
                        placeholder="Room / Lab"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-1.5">
                        {SLOT_COLORS.map(c => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`w-4 h-4 rounded-full cursor-pointer ${
                              editColor === c ? 'ring-2 ring-indigo-500 scale-110' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(slot.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
