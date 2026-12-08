import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Megaphone,
  CheckCircle2,
  BookOpen,
  Calendar,
  X,
  Lock,
  Unlock,
  AlertTriangle,
  Users,
  Download,
  Database
} from 'lucide-react';
import { useTasks } from '../../context/TaskContext';
import { AdminStudentsTab } from './AdminStudentsTab';
import { AdminSubjectsTab } from './AdminSubjectsTab';
import { AdminNoticesTab } from './AdminNoticesTab';
import { AdminTasksTab } from './AdminTasksTab';
import { AdminTimetableTab } from './AdminTimetableTab';

type AdminTab = 'roster' | 'subjects' | 'notices' | 'tasks' | 'timetable' | 'security';

export const AdminPortalModal: React.FC = () => {
  const {
    isUnlockAdminModalOpen,
    setIsUnlockAdminModalOpen,
    isAdmin,
    loginAdmin,
    logoutAdmin,
    announcements,
    tasks,
    subjects,
    timetableSlots,
    exportData,
    isSupabaseConnected
  } = useTasks();

  const [activeTab, setActiveTab] = useState<AdminTab>('roster');
  const [adminUsernameInput, setAdminUsernameInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isUnlockAdminModalOpen) return null;

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    const username = adminUsernameInput.trim().toLowerCase();
    const pass = adminPasswordInput.trim();

    if (username !== 'admin' && username !== 'iamcr') {
      setIsLoading(false);
      setErrorMsg('Invalid Username. Please enter "admin".');
      return;
    }

    const res = await loginAdmin(pass);
    setIsLoading(false);
    if (res.success) {
      setAdminUsernameInput('');
      setAdminPasswordInput('');
    } else {
      setErrorMsg(res.message || 'Invalid admin username or password.');
    }
  };

  return (
    <div
      id="admin-portal-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto"
      onClick={() => setIsUnlockAdminModalOpen(false)}
    >
      <div
        id="admin-portal-modal"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-5xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto animate-in zoom-in-95 duration-200"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] p-5 sm:p-6 bg-[var(--bg-card-subtle)]">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-2xl ${
                isAdmin
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
              }`}
            >
              {isAdmin ? <ShieldCheck className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-display font-extrabold text-[var(--text-main)]">
                  {isAdmin ? 'CR Admin Dashboard' : 'Admin Sign In'}
                </h2>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono font-bold uppercase tracking-wider border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Admin Active
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {isAdmin
                  ? 'Manage students, subjects, CR notices, tasks, and the weekly timetable'
                  : 'Sign in with your administrator credentials'}
              </p>
            </div>
          </div>
          <button
            id="close-admin-portal-modal-btn"
            onClick={() => setIsUnlockAdminModalOpen(false)}
            className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Not Authenticated / Login Form View */}
        {!isAdmin ? (
          <div className="p-5 sm:p-8 space-y-6 overflow-y-auto">
            <form onSubmit={handleAdminLogin} className="space-y-4 max-w-md mx-auto">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  Admin Username *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={adminUsernameInput}
                  onChange={e => setAdminUsernameInput(e.target.value)}
                  placeholder="Username"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-2.5 text-xs font-mono font-semibold text-[var(--text-main)] focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  Admin Password *
                </label>
                <input
                  type="password"
                  required
                  value={adminPasswordInput}
                  onChange={e => setAdminPasswordInput(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-2.5 text-xs font-mono font-semibold text-[var(--text-main)] focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 rounded-xl gradient-brand-bg text-white py-3 text-xs font-bold shadow-md shadow-indigo-500/25 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                <Unlock className="h-4 w-4" />
                <span>{isLoading ? 'Authenticating...' : 'Unlock CR Admin Dashboard'}</span>
              </button>
            </form>
          </div>
        ) : (
          /* Authenticated CR Admin Dashboard Tabs */
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center border-b border-[var(--border-subtle)] px-4 sm:px-6 bg-[var(--bg-card-subtle)] overflow-x-auto gap-1">
              <button
                onClick={() => setActiveTab('roster')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'roster'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Manage Students</span>
              </button>

              <button
                onClick={() => setActiveTab('subjects')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'subjects'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Manage Subjects ({subjects.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('notices')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'notices'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Megaphone className="h-3.5 w-3.5" />
                <span>CR Notices ({announcements.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('tasks')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'tasks'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Manage Tasks ({tasks.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('timetable')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'timetable'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Manage Timetable ({timetableSlots.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('security')}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'security'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Security & Backup</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {activeTab === 'roster' && <AdminStudentsTab isOpen={isUnlockAdminModalOpen && isAdmin} />}
              {activeTab === 'subjects' && <AdminSubjectsTab />}
              {activeTab === 'notices' && <AdminNoticesTab />}
              {activeTab === 'tasks' && <AdminTasksTab />}
              {activeTab === 'timetable' && <AdminTimetableTab />}

              {activeTab === 'security' && (
                <div className="space-y-6 max-w-lg mx-auto py-4">
                  <div className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-2">
                        <Database className="w-4 h-4 text-indigo-500" />
                        Database Status
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                          isSupabaseConnected
                            ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                        }`}
                      >
                        {isSupabaseConnected ? 'Supabase Live' : 'Cloud Disconnected'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      All students, subjects, CR notices, tasks, and timetable entries synchronize through Supabase.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] space-y-3">
                    <h4 className="text-xs font-bold text-[var(--text-main)] flex items-center gap-2">
                      <Download className="w-4 h-4 text-indigo-500" />
                      Data Backup & Export
                    </h4>
                    <p className="text-xs text-[var(--text-muted)]">
                      Download a JSON backup of tasks, subjects, timetable slots, and announcements.
                    </p>
                    <button
                      onClick={() => {
                        const data = exportData();
                        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `mscit_portal_backup_${new Date().toISOString().split('T')[0]}.json`;
                        a.click();
                      }}
                      className="px-4 py-2 rounded-xl gradient-brand-bg text-white text-xs font-bold shadow-xs hover:scale-105 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download JSON Backup</span>
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      logoutAdmin();
                      setIsUnlockAdminModalOpen(false);
                    }}
                    className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-md active:scale-95 transition-all cursor-pointer"
                  >
                    Lock & Exit Admin Mode
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
