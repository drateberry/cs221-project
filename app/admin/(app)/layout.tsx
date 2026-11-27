import Link from "next/link";
import { logoutAction } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/server/admin-auth";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/settings", "Settings"],
  ["/admin/participants", "Participants"],
  ["/admin/results", "Results"],
  ["/admin/scoring", "Blind scoring"],
  ["/admin/socratic", "Socratic review"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="min-h-screen">
      <nav className="flex flex-wrap items-center gap-4 border-b bg-gray-50 px-6 py-3 text-sm">
        <strong>Study admin</strong>
        {NAV.map(([href, label]) => <Link key={href} href={href} className="hover:underline">{label}</Link>)}
        <form action={logoutAction} className="ml-auto"><button className="text-gray-600 hover:underline">Log out</button></form>
      </nav>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
