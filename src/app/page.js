import HomeClient from "./HomeClient";

// This page depends entirely on client-side auth state, so it must never be
// statically prerendered at build time (that would run Firebase init on the
// build server, with no real request context — see HomeClient/useAuth).
export const dynamic = "force-dynamic";

export default function Page() {
  return <HomeClient />;
}
