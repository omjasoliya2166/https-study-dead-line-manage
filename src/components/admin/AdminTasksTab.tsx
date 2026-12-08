import React, { useState } from 'react';
import {
  CheckCircle2,
  Pin,
  Trash2,
  Edit3,
  Plus,
  Search,
  Check,
  X,
  RotateCcw
} from 'lucide-react';
import { useTasks } from '../../context/TaskContext';
import { useAuth } from '../../context/AuthContext';
import { Priority, Task, TaskStatus } from '../../types';

export const AdminTasksTab: React.FC = () => {
  const {
    tasks,
    subjects,
    createTask,
    updateTask,
    deleteTask,
    pinTask,
    verifyTask,
    toggleTaskComplete
  } = useTasks();
  const { user } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // New task state
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState(subjects[0]?.id || '');
  const [newDueDate, setNewDueDate] = useState(todayStr);
  const [newDueTime, setNewDueTime] = useState('23:59');
  const [newPriority, setNewPriority] = useState<Priority>('high');
  const [newDesc, setNewDesc] = useState('');
  const [newOfficial, setNewOfficial] = useState(true);
  const [newPinned, setNewPinned] = useState(false);

  // Edit task state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueTime, setEditDueTime] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('medium');
  const [editStatus, setEditStatus] = useState<TaskStatus>('not_started');
  const [editDesc, setEditDesc] = useState('');

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const created = await createTask({
      title: newTitle.trim(),
      description: newDesc.trim(),
      subjectId: newSubjectId || subjects[0]?.id || undefined,
      dueDate: newDueDate,
      dueTime: newDueTime || '23:59',
      priority: newPriority,
      status: 'not_started',
      progress: 0,
      tags: ['Official'],
      subtasks: [],
      assignedToIds: ['all'],
      createdById: user?.studentId || 'admin',
      createdByName: user?.fullName || 'CR Admin'
    });

    if (newPinned || newOfficial) {
      await updateTask(created.id, {
        isPinned: newPinned,
        isVerifiedOfficial: newOfficial,
        officialNote: newOfficial ? 'Official Class Deadline' : undefined
      });
    }

    setNewTitle('');
    setNewDesc('');
    setShowAddForm(false);
  };

  const startEdit = (task: Task) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditSubjectId(task.subjectId);
    setEditDueDate(task.dueDate);
    setEditDueTime(task.dueTime || '23:59');
    setEditPriority(task.priority);
    setEditStatus(task.status);
    setEditDesc(task.description || '');
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    const isDone = editStatus === 'completed';
    await updateTask(id, {
      title: editTitle.trim(),
      subjectId: editSubjectId,
      dueDate: editDueDate,
      dueTime: editDueTime || '23:59',
      priority: editPriority,
      status: editStatus,
      progress: isDone ? 100 : 0,
      completedAt: isDone ? new Date().toISOString() : undefined,
      description: editDesc.trim()
    });
    setEditingId(null);
  };

  const filteredTasks = tasks.filter(t => {
    if (statusFilter === 'active' && t.status === 'completed') return false;
    if (statusFilter === 'completed' && t.status !== 'completed') return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      (t.createdByName || '').toLowerCase().includes(q) ||
      (t.createdById || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-faint)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search tasks"
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
          >
            <option value="all">All ({tasks.length})</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-3.5 py-1.5 rounded-xl gradient-brand-bg text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? 'Close Form' : 'Add Official Task'}</span>
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleCreateTask} className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="Task title"
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
            />
            <select
              value={newSubjectId || subjects[0]?.id || ''}
              onChange={e => setNewSubjectId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
            >
              {subjects.length === 0 && <option value="">General / No Subject</option>}
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              type="date"
              required
              value={newDueDate}
              onChange={e => setNewDueDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-main)] focus:outline-none"
            />
            <input
              type="time"
              value={newDueTime}
              onChange={e => setNewDueTime(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-main)] focus:outline-none"
            />
            <select
              value={newPriority}
              onChange={e => setNewPriority(e.target.value as Priority)}
              className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <textarea
            rows={2}
            value={newDesc}
            onChange={e => setNewDesc(e.target.value)}
            placeholder="Instructions or notes"
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)]">
                <input type="checkbox" checked={newOfficial} onChange={e => setNewOfficial(e.target.checked)} />
                <span>Mark Official</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)]">
                <input type="checkbox" checked={newPinned} onChange={e => setNewPinned(e.target.checked)} />
                <span>Pin to Top</span>
              </label>
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl gradient-brand-bg text-white font-bold cursor-pointer"
            >
              Save Task
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
        {filteredTasks.length === 0 ? (
          <div className="p-6 text-center rounded-2xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            No tasks match your filter.
          </div>
        ) : (
          filteredTasks.map(task => {
            const subObj = subjects.find(s => s.id === task.subjectId);
            const isEditing = editingId === task.id;
            const isCompleted = task.status === 'completed';

            return (
              <div
                key={task.id}
                className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-indigo-500/40 transition-all space-y-2.5"
              >
                {!isEditing ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono">
                          {subObj?.code || task.subjectId}
                        </span>
                        <h4 className={`text-xs font-bold truncate ${isCompleted ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-main)]'}`}>
                          {task.title}
                        </h4>
                        {task.isPinned && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex items-center gap-1 border border-amber-500/20">
                            <Pin className="h-2.5 w-2.5" /> Pinned
                          </span>
                        )}
                        {task.isVerifiedOfficial && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-1 border border-emerald-500/20">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Official
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                        <span>Due: <strong>{task.dueDate} {task.dueTime}</strong></span>
                        <span>•</span>
                        <span className="capitalize">Priority: <strong>{task.priority}</strong></span>
                        <span>•</span>
                        <span>By: <strong>{task.createdByName || 'Student'} ({task.createdById || ''})</strong></span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => toggleTaskComplete(task.id)}
                        title={isCompleted ? 'Reopen Task' : 'Mark Completed'}
                        className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                          isCompleted
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-emerald-600'
                        }`}
                      >
                        {isCompleted ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        title="Edit Task"
                        className="p-2 rounded-xl bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-indigo-500 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => pinTask(task.id)}
                        title={task.isPinned ? 'Unpin Task' : 'Pin Task'}
                        className={`p-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          task.isPinned ? 'bg-amber-500 text-white' : 'bg-[var(--bg-card-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => verifyTask(task.id, 'Official Class Deadline')}
                        title="Toggle Verified Official"
                        className={`p-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          task.isVerifiedOfficial ? 'bg-emerald-600 text-white' : 'bg-[var(--bg-card-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete task "${task.title}"?`)) {
                            deleteTask(task.id, 'iamcr');
                          }
                        }}
                        title="Delete Task"
                        className="p-2 rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={e => setEditTitle(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
                      />
                      <select
                        value={editSubjectId}
                        onChange={e => setEditSubjectId(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                      >
                        {subjects.map(s => (
                          <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <input
                        type="date"
                        value={editDueDate}
                        onChange={e => setEditDueDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-mono"
                      />
                      <input
                        type="time"
                        value={editDueTime}
                        onChange={e => setEditDueTime(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs font-mono"
                      />
                      <select
                        value={editPriority}
                        onChange={e => setEditPriority(e.target.value as Priority)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                      <select
                        value={editStatus}
                        onChange={e => setEditStatus(e.target.value as TaskStatus)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="waiting">Waiting</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={e => setEditDesc(e.target.value)}
                      placeholder="Description"
                      className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs resize-none focus:outline-none"
                    />

                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(task.id)}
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
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
