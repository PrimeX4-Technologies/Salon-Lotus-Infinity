import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  CalendarDays,
  ChevronDown,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";

import { useAuth } from "../auth/AuthProvider";
import salonLogo from "../app/images/salon_logo.webp";

// Link to the separate staff application. Set VITE_STAFF_APP_URL in .env; "/admin" is only a placeholder fallback.
const staffAppUrl = import.meta.env.VITE_STAFF_APP_URL || "/admin";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `relative py-1 text-sm transition after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:transition ${
    isActive
      ? "text-[#d4af37] after:bg-[#d4af37]"
      : "text-zinc-300 after:bg-transparent hover:text-white"
  }`;

const menuItem =
  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-zinc-300 outline-none transition data-[highlighted]:bg-zinc-800 data-[highlighted]:text-white";

function AdminPanelLink({
  className = "",
  collapse = false,
}: {
  className?: string;
  collapse?: boolean;
}) {
  return (
    <a
      href={staffAppUrl}
      aria-label="Admin Panel"
      title="Admin Panel"
      className={`items-center gap-2 rounded-full bg-[#d4af37] px-4 py-2 text-sm font-medium text-black transition hover:bg-[#b8962a] ${className}`}
    >
      <LayoutGrid className="h-4 w-4 shrink-0" />
      <span className={collapse ? "hidden lg:inline" : ""}>Admin Panel</span>
    </a>
  );
}

export function SiteHeader({
  onLogin,
  onBook,
}: {
  onLogin: () => void;
  onBook: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout, isBootstrapping } = useAuth();

  const close = () => setMobileOpen(false);
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-900 bg-black/90 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 md:grid md:grid-cols-[1fr_auto_1fr] lg:px-8">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-3"
          onClick={close}
        >
          <img
            src={salonLogo}
            alt="Salon Lotus Infinity logo"
            className="h-14 w-14 shrink-0 object-contain"
          />
          <span className="hidden truncate font-serif text-lg text-white sm:block md:hidden lg:block">
            Salon Lotus Infinity
          </span>
        </Link>

        <nav
          className="hidden items-center gap-7 md:flex"
          aria-label="Main navigation"
        >
          <NavLink to="/" className={navClass}>
            Home
          </NavLink>
          <NavLink to="/catalog" className={navClass}>
            Services & products
          </NavLink>
          {user && (
            <NavLink to="/account" className={navClass}>
              My appointments
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-2 justify-self-end md:flex">
          <button
            onClick={onBook}
            className="flex items-center gap-2 rounded-xl bg-[#d4af37] px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-[#b8962a]"
          >
            <CalendarDays className="h-4 w-4" />
            Book now
          </button>
          {!isBootstrapping &&
            (user ? (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger className="flex items-center gap-2 rounded-xl border border-zinc-800 px-3 py-2.5 text-sm text-zinc-200 outline-none transition hover:border-zinc-600 focus-visible:border-[#d4af37] data-[state=open]:border-[#d4af37]">
                  <UserRound className="h-4 w-4 text-[#d4af37]" />
                  <span className="max-w-24 truncate">{user.name}</span>
                  <ChevronDown className="h-4 w-4 text-zinc-500" />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-[80] min-w-52 rounded-xl border border-zinc-800 bg-[#0e0e0e] p-1.5 shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
                  >
                    <DropdownMenu.Item asChild>
                      <Link to="/account" className={menuItem}>
                        <CalendarDays className="h-4 w-4" />
                        My appointments
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="my-1 h-px bg-zinc-800" />
                    <DropdownMenu.Item
                      onSelect={() => void logout()}
                      className={menuItem}
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            ) : (
              <button
                onClick={onLogin}
                className="flex items-center gap-2 rounded-xl border border-zinc-800 px-4 py-2.5 text-sm text-zinc-200 transition hover:border-[#d4af37]"
              >
                <LogIn className="h-4 w-4" />
                Sign in
              </button>
            ))}
          <AdminPanelLink collapse className="flex" />
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <AdminPanelLink className="flex px-3 py-1.5" />
          <button
            className="rounded-lg p-2 text-zinc-300"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
          >
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav"
          className="border-t border-zinc-900 bg-black px-4 py-5 md:hidden"
        >
          <nav className="flex flex-col gap-4" aria-label="Mobile navigation">
            <NavLink to="/" className={navClass} onClick={close}>
              Home
            </NavLink>
            <NavLink to="/catalog" className={navClass} onClick={close}>
              Services & products
            </NavLink>
            {user && (
              <NavLink to="/account" className={navClass} onClick={close}>
                My appointments
              </NavLink>
            )}
            <button
              onClick={() => {
                close();
                onBook();
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#d4af37] py-3 font-semibold text-black"
            >
              <Sparkles className="h-4 w-4" />
              Book now
            </button>
            {!isBootstrapping &&
              (user ? (
                <button
                  onClick={() => {
                    close();
                    void logout();
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 py-3 text-zinc-300"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              ) : (
                <button
                  onClick={() => {
                    close();
                    onLogin();
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 py-3 text-zinc-300"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in
                </button>
              ))}
          </nav>
        </div>
      )}
    </header>
  );
}
