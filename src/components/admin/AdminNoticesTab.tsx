import React, { useState } from 'react';
import { Megaphone, Send, Trash2, Edit3, Pin, Check, X } from 'lucide-react';
import { useTasks } from '../../context/TaskContext';
import { ClassAnnouncement } from '../../types';

export const AdminNoticesTab: React.FC = () => {
  const {
    announcements,
    subjects,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement
  } = useTasks();

  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annAuthorName, setAnnAuthorName] = useState('CR Admin');
  const [annSubjectId, setAnnSubjectId] = useState<string>('all');
  const [annPriority, setAnnPriority] = useState<'normal' | 'urgent'>('normal');
  const [annIsPinned, setAnnIsPinned] = useState(false);

  // Edit notice state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editSubjectId, setEditSubjectId] = useState<string>('all');
  const [editPriority, setEditPriority] = useState<'normal' | 'urgent'>('normal');
  const [editPinned, setEditPinned] = useState(false);

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    await createAnnouncement(
      {
        title: annTitle.trim(),
        content: annContent.trim(),
        subjectId: annSubjectId === 'all' ? undefined : annSubjectId,
        authorName: annAuthorName.trim() || 'CR Admin',
        authorRole: 'CR Admin',
        priority: annPriority,
        isPinned: annIsPinned
      },
      'iamcr'
    );

    setAnnTitle('');
    setAnnContent('');
    setAnnSubjectId('all');
    setAnnPriority('normal');
    setAnnIsPinned(false);
  };

  const startEdit = (ann: ClassAnnouncement) => {
    setEditingId(ann.id);
    setEditTitle(ann.title);
    setEditContent(ann.content);
    setEditSubjectId(ann.subjectId || 'all');
    setEditPriority(ann.priority || 'normal');
    setEditPinned(Boolean(ann.isPinned));
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    await updateAnnouncement(id, {
      title: editTitle.trim(),
      content: editContent.trim(),
      subjectId: editSubjectId === 'all' ? undefined : editSubjectId,
      priority: editPriority,
      isPinned: editPinned
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Broadcast CR Notice Form */}
      <form
        onSubmit={handleCreateAnnouncement}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Post Official CR Notice</span>
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={annSubjectId}
              onChange={e => setAnnSubjectId(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold focus:outline-none"
            >
              <option value="all">All Subjects</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
            <select
              value={annPriority}
              onChange={e => setAnnPriority(e.target.value as 'normal' | 'urgent')}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-bold focus:outline-none"
            >
              <option value="normal">Normal Notice</option>
              <option value="urgent">Urgent / Critical</option>
            </select>
          </div>
        </div>

        <input
          type="text"
          required
          value={annTitle}
          onChange={e => setAnnTitle(e.target.value)}
          placeholder="Notice title"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-main)] focus:border-indigo-500 focus:outline-none"
        />

        <textarea
          required
          rows={3}
          value={annContent}
          onChange={e => setAnnContent(e.target.value)}
          placeholder="Notice details"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs text-[var(--text-main)] focus:border-indigo-500 focus:outline-none resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={annAuthorName}
              onChange={e => setAnnAuthorName(e.target.value)}
              placeholder="Author name"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-main)] w-48"
            />
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={annIsPinned}
                onChange={e => setAnnIsPinned(e.target.checked)}
              />
              <span>Pin</span>
            </label>
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl gradient-brand-bg text-white px-4 py-2 text-xs font-bold shadow-md hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Publish Notice</span>
          </button>
        </div>
      </form>

      {/* Active Notices List */}
      <div>
        <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-3">
          Active Class Notices ({announcements.length})
        </h4>
        {announcements.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] italic">No class notices posted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {announcements.map(ann => {
              const isEditing = editingId === ann.id;
              const subObj = subjects.find(s => s.id === ann.subjectId);

              return (
                <div
                  key={ann.id}
                  className={`p-4 rounded-2xl border ${
                    ann.priority === 'urgent'
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-[var(--bg-card-subtle)] border-[var(--border-subtle)]'
                  }`}
                >
                  {!isEditing ? (
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                              ann.priority === 'urgent'
                                ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30'
                                : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                            }`}
                          >
                            {ann.priority === 'urgent' ? 'Urgent Notice' : 'Notice'}
                          </span>
                          {subObj && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                              {subObj.code}
                            </span>
                          )}
                          {ann.isPinned && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Pinned
                            </span>
                          )}
                          <h4 className="text-xs font-bold text-[var(--text-main)]">{ann.title}</h4>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{ann.content}</p>
                        <p className="text-[10px] text-[var(--text-faint)] pt-1">
                          Posted by <strong>{ann.authorName}</strong> • {new Date(ann.createdAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => updateAnnouncement(ann.id, { isPinned: !ann.isPinned })}
                          title={ann.isPinned ? 'Unpin Notice' : 'Pin Notice'}
                          className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                            ann.isPinned ? 'bg-amber-500 text-white' : 'text-[var(--text-muted)] hover:bg-[var(--bg-card)]'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(ann)}
                          title="Edit Notice"
                          className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-indigo-500 hover:bg-[var(--bg-card)] transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete notice "${ann.title}"?`)) {
                              deleteAnnouncement(ann.id);
                            }
                          }}
                          title="Delete Notice"
                          className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={e => setEditTitle(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)] focus:outline-none"
                      />
                      <textarea
                        rows={3}
                        value={editContent}
                        onChange={e => setEditContent(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none resize-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <select
                            value={editSubjectId}
                            onChange={e => setEditSubjectId(e.target.value)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs"
                          >
                            <option value="all">All Subjects</option>
                            {subjects.map(s => (
                              <option key={s.id} value={s.id}>{s.code}</option>
                            ))}
                          </select>
                          <select
                            value={editPriority}
                            onChange={e => setEditPriority(e.target.value as 'normal' | 'urgent')}
                            className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs"
                          >
                            <option value="normal">Normal</option>
                            <option value="urgent">Urgent</option>
                          </select>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editPinned}
                              onChange={e => setEditPinned(e.target.checked)}
                            />
                            <span>Pinned</span>
                          </label>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(ann.id)}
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
            })}
          </div>
        )}
      </div>
    </div>
  );
};
