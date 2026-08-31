import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Menu, X, GraduationCap, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const links = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/chat", label: "AI Assistant" },
  { to: "/study-plan", label: "Study Plan" },
  { to: "/performance", label: "Performance" },
  { to: "/quiz", label: "Quiz" },
  { to: "/profile", label: "Profile" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <nav className="sticky top-0 z-40 border-b border-border bg-white/80 backdrop-blur-md">
      <div className="container flex h-16 items-center justify-between">
        <NavLink to="/dashboard" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            StudyCompanion
          </span>
        </NavLink>

        <button
          className="rounded-md p-2 text-foreground/70 hover:bg-muted md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <ul className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <li key={l.to}>
              <NavLink
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-2 text-sm font-medium text-foreground/70 transition-colors hover:bg-primary-light hover:text-primary",
                    isActive && "bg-primary-light text-primary",
                  )
                }>
                {l.label}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              onClick={handleLogout}
              className="ml-1 flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </li>
        </ul>
      </div>

      {open && (
        <ul className="flex flex-col gap-1 border-t border-border bg-white p-3 md:hidden animate-slide-up">
          {links.map((l) => (
            <li key={l.to}>
              <NavLink
                to={l.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "block rounded-md px-3 py-2.5 text-sm font-medium text-foreground/70",
                    isActive && "bg-primary-light text-primary",
                  )
                }>
                {l.label}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-1.5 rounded-md px-3 py-2.5 text-sm font-semibold text-rose-600">
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </li>
        </ul>
      )}
    </nav>
  );
}
