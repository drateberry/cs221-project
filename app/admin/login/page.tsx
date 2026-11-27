import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "@/app/admin/actions";
import { isAdmin } from "@/lib/server/admin-auth";

export default async function AdminLogin() {
  await connection();
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto max-w-sm px-6 py-16">
      <h1 className="mb-6 text-xl font-semibold">Study admin</h1>
      <ActionForm action={loginAction} submitLabel="Log in">
        <label className="block text-sm" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
      </ActionForm>
    </main>
  );
}
