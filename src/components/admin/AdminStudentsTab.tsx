import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Search,
  KeyRound,
  Trash2,
  Edit3,
  Check,
  X,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { AuthorizedStudent } from '../../lib/authorizedRoster';
import { supabaseService } from '../../services/supabaseService';

interface AdminStudentsTabProps {
  isOpen: boolean;
}

export const AdminStudentsTab: React.FC<AdminStudentsTabProps> = ({ isOpen }) => {
  const [rosterList, setRosterList] = useState<AuthorizedStudent[]>([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Add student state
  const [newStudentId, setNewStudentId] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentPassword, setNewStudentPassword] = useState('');

  // Inline edit student state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editStudentIdVal, setEditStudentIdVal] = useState('');
  const [editStudentNameVal, setEditStudentNameVal] = useState('');

  // Inline change password state
  const [passwordTargetId, setPasswordTargetId] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const cloudStudents = await supabaseService.fetchAuthorizedStudents();
      setRosterList(cloudStudents);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadRoster();
    }
  }, [isOpen, loadRoster]);

  const clearFeedback = () => {
    setActionSuccess('');
    setActionError('');
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const cleanId = newStudentId.trim().toUpperCase();
    const cleanName = newStudentName.trim();
    if (!cleanId || !cleanName) {
      setActionError('Student ID and Full Name are required.');
      return;
    }
    if (newStudentPassword && newStudentPassword.length < 4) {
      setActionError('Initial password must be at least 4 characters long.');
      return;
    }

    const res = await supabaseService.adminManageStudent({
      action: 'create',
      studentId: cleanId,
      fullName: cleanName,
      password: newStudentPassword || undefined
    });

    if (!res.success) {
      setActionError(res.error || 'Failed to add student.');
      return;
    }

    await loadRoster();
    setActionSuccess(
      newStudentPassword
        ? `Added student ${cleanName} (${cleanId}) with an active login password.`
        : `Added student ${cleanName} (${cleanId}) to the roster.`
    );
    setNewStudentId('');
    setNewStudentName('');
    setNewStudentPassword('');
  };

  const startEdit = (student: AuthorizedStudent) => {
    clearFeedback();
    setPasswordTargetId(null);
    setEditingStudentId(student.studentId);
    setEditStudentIdVal(student.studentId);
    setEditStudentNameVal(student.fullName);
  };

  const handleSaveEdit = async (originalStudentId: string) => {
    clearFeedback();
    const cleanNewId = editStudentIdVal.trim().toUpperCase();
    const cleanName = editStudentNameVal.trim();
    if (!cleanNewId || !cleanName) {
      setActionError('Student ID and Full Name cannot be empty.');
      return;
    }

    const res = await supabaseService.adminManageStudent({
      action: 'update',
      studentId: originalStudentId,
      newStudentId: cleanNewId,
      fullName: cleanName
    });

    if (!res.success) {
      setActionError(res.error || 'Failed to update student.');
      return;
    }

    setEditingStudentId(null);
    await loadRoster();
    setActionSuccess(`Updated student ${cleanName} (${cleanNewId}).`);
  };

  const startChangePassword = (studentId: string) => {
    clearFeedback();
    setEditingStudentId(null);
    setPasswordTargetId(studentId);
    setNewPasswordInput('');
  };

  const handleSavePassword = async (student: AuthorizedStudent) => {
    clearFeedback();
    if (newPasswordInput.length < 4) {
      setActionError('New password must be at least 4 characters long.');
      return;
    }

    const res = await supabaseService.adminManageStudent({
      action: 'set_password',
      studentId: student.studentId,
      password: newPasswordInput
    });

    if (!res.success) {
      setActionError(res.error || 'Failed to update password.');
      return;
    }

    setPasswordTargetId(null);
    setNewPasswordInput('');
    await loadRoster();
    setActionSuccess(`Password updated in Supabase Auth for ${student.fullName} (${student.studentId}).`);
  };

  const handleDeleteStudent = async (student: AuthorizedStudent) => {
    if (!confirm(`Remove ${student.fullName} (${student.studentId})? This also deletes their Supabase login account.`)) {
      return;
    }
    clearFeedback();

    const res = await supabaseService.adminManageStudent({
      action: 'delete',
      studentId: student.studentId
    });

    if (!res.success) {
      setActionError(res.error || 'Failed to remove student.');
      return;
    }

    await loadRoster();
    setActionSuccess(`Removed ${student.fullName} (${student.studentId}).`);
  };

  const registeredCount = rosterList.filter(s => s.isRegistered).length;
  const pendingCount = rosterList.length - registeredCount;

  const filteredRoster = rosterList.filter(
    s =>
      s.studentId.toLowerCase().includes(rosterSearch.toLowerCase().trim()) ||
      s.fullName.toLowerCase().includes(rosterSearch.toLowerCase().trim())
  );

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)] font-bold">Total Students</span>
          <p className="font-mono text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{rosterList.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)] font-bold">Active Accounts</span>
          <p className="font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{registeredCount}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)]">
          <span className="text-[var(--text-muted)] font-bold">Pending Registration</span>
          <p className="font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{pendingCount}</p>
        </div>
      </div>

      {/* Add Student Form */}
      <form onSubmit={handleAddStudent} className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h4 className="font-bold text-xs text-[var(--text-main)]">Add Student</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={newStudentId}
            onChange={e => setNewStudentId(e.target.value)}
            placeholder="Student ID / Roll No"
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono font-semibold uppercase text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />

          <input
            type="text"
            required
            value={newStudentName}
            onChange={e => setNewStudentName(e.target.value)}
            placeholder="Full name"
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />

          <input
            type="password"
            value={newStudentPassword}
            onChange={e => setNewStudentPassword(e.target.value)}
            placeholder="Initial password (optional)"
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-faint)]">
            Leave password empty to allow first-time student registration, or set one to activate immediately.
          </span>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl gradient-brand-bg text-white text-xs font-bold shadow-xs hover:scale-[1.02] transition-all cursor-pointer"
          >
            + Add Student
          </button>
        </div>
      </form>

      {/* Feedback Alerts */}
      {actionSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Student List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-2">
            <Users className="w-3.5 h-3.5" />
            <span>Students ({filteredRoster.length})</span>
          </h4>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-faint)]" />
            <input
              type="text"
              value={rosterSearch}
              onChange={e => setRosterSearch(e.target.value)}
              placeholder="Search student ID or name"
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
            />
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)]">
          {loading ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">Loading students from Supabase...</div>
          ) : filteredRoster.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">No students found.</div>
          ) : (
            filteredRoster.map(s => {
              const isEditing = editingStudentId === s.studentId;
              const isChangingPw = passwordTargetId === s.studentId;

              return (
                <div key={s.studentId} className="p-3 bg-[var(--bg-card)] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[11px]">
                        {s.studentId}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--text-main)] truncate">{s.fullName}</p>
                        <span className="text-[10px] text-[var(--text-faint)] font-mono">
                          {s.studentId.toLowerCase()}@mscit.edu
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {s.isRegistered ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-500/20">
                          Registered
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold border border-amber-500/20">
                          Pending
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-indigo-500 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="Edit Student Details"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => startChangePassword(s.studentId)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:text-amber-500 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="Change Password"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Password</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteStudent(s)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Remove Student"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="p-3 rounded-xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={editStudentIdVal}
                        onChange={e => setEditStudentIdVal(e.target.value)}
                        placeholder="Student ID"
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono font-semibold uppercase text-[var(--text-main)] sm:w-36 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editStudentNameVal}
                        onChange={e => setEditStudentNameVal(e.target.value)}
                        placeholder="Full name"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(s.studentId)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStudentId(null)}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {isChangingPw && (
                    <div className="p-3 rounded-xl bg-[var(--bg-card-subtle)] border border-amber-500/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-500 flex-shrink-0 hidden sm:block" />
                      <input
                        type="password"
                        autoFocus
                        value={newPasswordInput}
                        onChange={e => setNewPasswordInput(e.target.value)}
                        placeholder="New password (min 4 characters)"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSavePassword(s)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Set Password</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPasswordTargetId(null)}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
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
    </div>
  );
};
