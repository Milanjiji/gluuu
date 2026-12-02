import Header from "@/components/header";
import { SettingsPanel } from "@/components/auth/settings-panel";

export default function SettingsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <Header />
      <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Account Settings</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Manage your profile and account deletion.
          </p>
        </div>
        <SettingsPanel />
      </main>
    </div>
  );
}
