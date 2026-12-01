import { LayoutGrid } from "lucide-react";

const staffAppUrl = import.meta.env.VITE_STAFF_APP_URL || "/admin";

export function SiteHeader() {
  return (
    <header className="absolute top-0 left-0 z-50 w-full bg-transparent">
      <div className="flex w-full items-center justify-end px-4 py-4 sm:px-6 lg:px-8">
        <a
          href={staffAppUrl}
          className="inline-flex items-center gap-2 rounded-full bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-black shadow-md transition-all duration-200 hover:bg-[#b8962a]"
        >
          <LayoutGrid className="h-4 w-4" />
          Admin Panel
        </a>
      </div>
    </header>
  );
}
