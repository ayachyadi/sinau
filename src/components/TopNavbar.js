"use client";

import { useState } from "react";
import Link from "next/link";

export default function TopNavbar({ canManageBank, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-brand-100 bg-white/90 px-5 py-3 backdrop-blur">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/horizontal.svg" alt="Sinau" className="h-7 w-auto" />

        <button
          aria-label="Buka menu"
          onClick={() => setMenuOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-700"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {menuOpen && (
        <div
          className="fixed inset-0 z-30 flex justify-end bg-black/30"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="flex h-full w-64 flex-col gap-1 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-bold text-neutral-800">Menu</span>
              <button onClick={() => setMenuOpen(false)} aria-label="Tutup menu" className="text-neutral-400">
                ✕
              </button>
            </div>

            <Link
              href="/profile"
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-800 hover:bg-brand-50"
            >
              Profil
            </Link>

            {canManageBank && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-800 hover:bg-brand-50"
              >
                Kelola Bank Soal
              </Link>
            )}

            <button
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
              className="mt-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-500 hover:bg-red-50"
            >
              Keluar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
