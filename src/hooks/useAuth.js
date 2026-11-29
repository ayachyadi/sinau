"use client";

import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { getUserProfile } from "@/lib/userProfile";
import { flushQueuedAttempts } from "@/lib/syncAttempts";
import { canManageQuestionBank, isAdminRole, normalizeRole } from "@/lib/roles";

export function useAuth() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          // Force-refresh the ID token so newly assigned custom claims (for
          // example role=admin) are available immediately after login.
          const tokenResult = await firebaseUser.getIdTokenResult(true);
          const nextRole = normalizeRole(tokenResult.claims?.role);
          setRole(nextRole);
        } catch (error) {
          console.error("Gagal membaca role Firebase:", error);
          setRole(normalizeRole(null));
        }
        const p = await getUserProfile(firebaseUser.uid);
        setProfile(p);
      } else {
        setProfile(null);
        setRole(normalizeRole(null));
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Drain any quiz attempts that were finished offline and are still waiting
  // to reach Firestore — once when the user is known, and again every time
  // the browser regains connectivity (a closed/reopened app, or a laptop
  // waking up on wifi, both fire this).
  useEffect(() => {
    if (!user) return;
    flushQueuedAttempts(user.uid);
    function handleOnline() {
      flushQueuedAttempts(user.uid);
    }
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [user]);

  async function signInWithGoogle() {
    await signInWithPopup(auth, googleProvider);
  }

  // Returns the newly created Firebase user so the caller can save the
  // profile (nama anak, kelas) in the same step, before any redirect happens.
  async function registerWithEmail(email, password) {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    return credential.user;
  }

  async function signInWithEmail(email, password) {
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function logOut() {
    await signOut(auth);
  }

  async function refreshProfile() {
    if (user) setProfile(await getUserProfile(user.uid));
  }

  const isProfileComplete = Boolean(profile?.childName && profile?.grade);
  const isAdmin = isAdminRole(role);
  const canManageBank = canManageQuestionBank(role);

  return {
    user,
    profile,
    loading,
    role,
    isAdmin,
    canManageBank,
    isProfileComplete,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    logOut,
    refreshProfile,
  };
}
