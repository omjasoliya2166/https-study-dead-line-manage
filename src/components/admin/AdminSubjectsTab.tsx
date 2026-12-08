import React, { useState } from 'react';
import { BookOpen, Plus, Edit3, Trash2, Check, X, User } from 'lucide-react';
import { useTasks } from '../../context/TaskContext';
import { Subject } from '../../types';

const PRESET_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#0ea5e9',
  '#f97316',
  '#14b8a6'
];

export const AdminSubjectsTab: React.FC = () => {
  const { subjects, addSubject, updateSubject, deleteSubject } = useTasks();

  // Add Subject form
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [professor, setProfessor] = useState('');
  const [credits, setCredits] = useState(4);
  const [semester, setSemester] = useState(2);
  const [color, setColor] = useState('#3b82f6');

  // Edit Subject state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editProfessor, setEditProfessor] = useState('');
  const [editCredits, setEditCredits] = useState(4);
  const [editSemester, setEditSemester] = useState(2);
  const [editColor, setEditColor] = useState('#3b82f6');

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;

    addSubject({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      professor: professor.trim() || 'Faculty',
      teacherName: professor.trim() || 'Faculty',
      credits: Number(credits) || 4,
      semester: Number(semester) || 2,
      color
    });

    setName('');
    setCode('');
    setProfessor('');
    setCredits(4);
    setSemester(2);
    setColor('#3b82f6');
  };

  const startEdit = (sub: Subject) => {
    setEditingId(sub.id);
    setEditName(sub.name);
    setEditCode(sub.code);
    setEditProfessor(sub.professor || sub.teacherName || '');
    setEditCredits(sub.credits || 4);
    setEditSemester(sub.semester || 2);
    setEditColor(sub.color || '#3b82f6');
  };

  const handleSaveEdit = (id: string) => {
    if (!editName.trim() || !editCode.trim()) return;
    const profVal = editProfessor.trim() || 'Faculty';
    updateSubject(id, {
      name: editName.trim(),
      code: editCode.trim().toUpperCase(),
      professor: profVal,
      teacherName: profVal,
      credits: Number(editCredits) || 4,
      semester: Number(editSemester) || 2,
      color: editColor
    });
    setEditingId(null);
  };

  const handleDelete = (sub: Subject) => {
    if (confirm(`Delete subject "${sub.code} — ${sub.name}"?`)) {
      deleteSubject(sub.id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Add Subject Form */}
      <form onSubmit={handleAddSubject} className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-3 text-xs">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h4 className="font-bold text-[var(--text-main)]">Add Subject</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Subject name"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            required
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="Course code"
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono font-bold uppercase text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={professor}
            onChange={e => setProfessor(e.target.value)}
            placeholder="Professor / Instructor name"
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">Credits:</label>
            <input
              type="number"
              min={1}
              max={10}
              value={credits}
              onChange={e => setCredits(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-main)] focus:outline-none"
            />
          </div>
          <select
            value={semester}
            onChange={e => setSemester(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
          >
            <option value={1}>Semester 1</option>
            <option value={2}>Semester 2</option>
            <option value={3}>Semester 3</option>
            <option value={4}>Semester 4</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Color:</span>
            {PRESET_COLORS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                  color === c ? 'ring-2 ring-indigo-500 ring-offset-1 scale-110' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl gradient-brand-bg text-white text-xs font-bold shadow-xs hover:scale-[1.02] transition-all cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subject</span>
          </button>
        </div>
      </form>

      {/* Subjects List */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Subjects & Professors ({subjects.length})</span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {subjects.map(sub => {
            const isEditing = editingId === sub.id;

            return (
              <div
                key={sub.id}
                className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3 text-xs"
              >
                {!isEditing ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-xs font-bold px-2.5 py-0.5 rounded-md text-white font-mono"
                          style={{ backgroundColor: sub.color }}
                        >
                          {sub.code}
                        </span>
                        <span className="text-[11px] text-[var(--text-faint)] font-mono">
                          {sub.credits || 4} Cr • Sem {sub.semester || 2}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(sub)}
                          className="px-2 py-1 rounded-lg bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-indigo-500 font-semibold flex items-center gap-1 cursor-pointer"
                          title="Edit Subject & Professor"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sub)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Delete Subject"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-[var(--text-main)]">{sub.name}</h4>
                      <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 mt-1">
                        <User className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Professor: <strong className="text-[var(--text-main)]">{sub.professor || sub.teacherName || 'Faculty'}</strong></span>
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        placeholder="Subject name"
                        className="col-span-2 px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editCode}
                        onChange={e => setEditCode(e.target.value)}
                        placeholder="Code"
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-mono font-bold uppercase text-[var(--text-main)] focus:outline-none"
                      />
                    </div>

                    <input
                      type="text"
                      value={editProfessor}
                      onChange={e => setEditProfessor(e.target.value)}
                      placeholder="Professor / Instructor name"
                      className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={editCredits}
                        onChange={e => setEditCredits(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-main)] focus:outline-none"
                      />
                      <select
                        value={editSemester}
                        onChange={e => setEditSemester(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                      >
                        <option value={1}>Semester 1</option>
                        <option value={2}>Semester 2</option>
                        <option value={3}>Semester 3</option>
                        <option value={4}>Semester 4</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-1.5">
                        {PRESET_COLORS.map(c => (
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
                          onClick={() => handleSaveEdit(sub.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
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
          })}
        </div>
      </div>
    </div>
  );
};
