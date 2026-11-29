// Role definitions shared by client and server code (no Firebase imports here).
//
// A user's role lives in a Firebase Auth custom claim named `role`. Custom
// claims can only be set from a trusted server via the Admin SDK (see
// scripts/setUserRole.js), so a user can never promote themselves — unlike a
// `role` field in Firestore, which the user could edit in their own profile.
//
// Firestore rules read the same claim (`request.auth.token.role`); keep the
// role names here and in firestore.rules in sync.

export const ROLES = {
  STUDENT: "student",
  PARENT: "parent",
  TEACHER: "teacher",
  ADMIN: "admin",
};

export const ALL_ROLES = Object.values(ROLES);

// Accounts that predate roles (or were created through the normal sign-up
// form) have no claim. They are treated as parents — that is what the sign-up
// form creates (parent account + child's name and grade).
export const DEFAULT_ROLE = ROLES.PARENT;

export const ROLE_LABELS = {
  student: "Siswa",
  parent: "Orang Tua",
  teacher: "Guru",
  admin: "Admin",
};

// Roles allowed to manage the question bank (add/edit/delete subjects and
// questions, import JSON, generate questions with AI).
export const QUESTION_BANK_MANAGER_ROLES = [ROLES.TEACHER, ROLES.ADMIN];

export function normalizeRole(value) {
  return ALL_ROLES.includes(value) ? value : DEFAULT_ROLE;
}

export function isAdminRole(role) {
  return role === ROLES.ADMIN;
}

export function canManageQuestionBank(role) {
  return QUESTION_BANK_MANAGER_ROLES.includes(role);
}
