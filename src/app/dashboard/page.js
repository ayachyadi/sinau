import DashboardClient from "./DashboardClient";

// Auth-gated, per-user content — never statically prerendered at build time.
export const dynamic = "force-dynamic";

export default function Page() {
  return <DashboardClient />;
}
