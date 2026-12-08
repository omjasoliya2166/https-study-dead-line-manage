// ============================================================
// MSc IT Batch Authorized Roster Types & Registration Code
// Roster and authentication data are stored exclusively in Supabase.
// ============================================================

export interface AuthorizedStudent {
  studentId: string;        // Roll Number e.g. "202612045" or "24MSCIT001"
  fullName: string;         // Authorized Student Full Name
  registrationCode: string; // Batch-wide or per-student registration passcode (default: "MSCIT2026")
  isRegistered?: boolean;
  registeredAt?: string;
}

export interface StudentProfile {
  id: string;              // Unique internal user ID
  studentId: string;       // Roll Number
  fullName: string;
  email?: string;
  registeredAt: string;
  role: 'student' | 'cr_admin';
}

// Default registration code for MSc IT batch
export const DEFAULT_BATCH_REGISTRATION_CODE = 'MSCIT2026';
