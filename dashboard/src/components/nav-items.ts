import { HistoryIcon, HomeIcon, IndianRupeeIcon, SlidersHorizontalIcon, UsersIcon } from "lucide-react";

export const navItems = [
  { href: "/overview", label: "Overview", shortLabel: "Overview", icon: HomeIcon },
  { href: "/tenants", label: "Tenants", shortLabel: "Tenants", icon: UsersIcon },
  { href: "/payments", label: "Payments", shortLabel: "Payments", icon: IndianRupeeIcon },
  { href: "/rent-history", label: "Rent history", shortLabel: "History", icon: HistoryIcon },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: SlidersHorizontalIcon },
];
