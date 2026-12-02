import { GraduationCap } from 'lucide-react';

export function AuthCard({ children }) {
  return (
    <main className="min-h-[100dvh] grid place-items-center bg-canvas text-ink px-4 py-6 sm:p-10">
      <div className="w-full max-w-sm rounded-lg border border-hairline bg-surface p-6 sm:p-8">
        <header className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-md bg-utm-soft text-utm">
            <GraduationCap className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="font-heading text-3xl font-semibold text-utm">SISRI</h1>
          <p className="mt-1 text-sm text-muted">Sistem Informasi Skripsi UTM</p>
        </header>
        {children}
      </div>
    </main>
  );
}
