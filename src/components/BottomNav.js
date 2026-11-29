"use client";

import Link from "next/link";
import Avatar from "@/components/Avatar";

function HomeIcon({ active }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 11.5 12 4l8 7.5M6 9.5V20h5v-5h2v5h5V9.5"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BookIcon({ active }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5v-13ZM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5v-13Z"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChartIcon({ active }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20V10M11 20V4M18 20v-7"
        stroke="currentColor"
        strokeWidth={active ? 2.5 : 2}
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavItem({ href, label, active, icon: Icon }) {
  return (
    <Link href={href} className="flex flex-1 flex-col items-center gap-0.5 py-1.5">
      <span className={active ? "text-brand-600" : "text-neutral-300"}>
        <Icon active={active} />
      </span>
      <span className={`text-[10px] font-semibold ${active ? "text-brand-600" : "text-neutral-300"}`}>
        {label}
      </span>
    </Link>
  );
}

export default function BottomNav({ active, profile }) {
  return (
    <nav className="fixed bottom-0 left-1/2 z-20 w-full max-w-md -translate-x-1/2 border-t border-brand-100 bg-white">
      <div className="flex items-center justify-around">
        <NavItem href="/dashboard" label="Home" active={active === "home"} icon={HomeIcon} />
        <NavItem href="/belajar" label="Belajar" active={active === "belajar"} icon={BookIcon} />
        <NavItem href="/analytics" label="Analytics" active={active === "analytics"} icon={ChartIcon} />
        <Link href="/profile" className="flex flex-1 flex-col items-center gap-0.5 py-1.5">
          <Avatar url={profile?.childPhotoURL} name={profile?.childName} size={24} />
          <span className={`text-[10px] font-semibold ${active === "profile" ? "text-brand-600" : "text-neutral-300"}`}>
            Profil
          </span>
        </Link>
      </div>
    </nav>
  );
}
