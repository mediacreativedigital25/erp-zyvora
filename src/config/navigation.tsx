import React from 'react';
import {
  Building2,
  CalendarCheck,
  Layers,
  Package,
  Users,
  LayoutDashboard,
  Boxes,
  Handshake,
  ShoppingCart,
  Wallet,
  BookOpen,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import type { UserRole } from '../types/erp';
import { navSectionManifest } from './navigationManifest';
import { hasMenuCrudPermission } from '../lib/permissions';

export interface NavChild {
  id: string;
  label: string;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  page?: string;
  requiredRole?: UserRole;
  moduleId?: string;
  children?: NavChild[];
}

export interface NavSection {
  id: string;
  label: string;
  requiredRole?: UserRole;
  groups: NavGroup[];
}

const ICON_MAP: Record<string, React.ReactNode> = {
  LayoutDashboard: <LayoutDashboard className="w-4 h-4" />,
  Layers: <Layers className="w-4 h-4" />,
  ShieldCheck: <ShieldCheck className="w-4 h-4" />,
  Building2: <Building2 className="w-4 h-4" />,
  Users: <Users className="w-4 h-4" />,
  Package: <Package className="w-4 h-4" />,
  Boxes: <Boxes className="w-4 h-4" />,
  Handshake: <Handshake className="w-4 h-4" />,
  ShoppingCart: <ShoppingCart className="w-4 h-4" />,
  CalendarCheck: <CalendarCheck className="w-4 h-4" />,
  Wallet: <Wallet className="w-4 h-4" />,
  BookOpen: <BookOpen className="w-4 h-4" />,
  BarChart3: <BarChart3 className="w-4 h-4" />,
};

export const navSections: NavSection[] = navSectionManifest.map((sec) => ({
  id: sec.id,
  label: sec.label,
  requiredRole: sec.requiredRole as UserRole | undefined,
  groups: sec.groups.map((grp) => ({
    id: grp.id,
    label: grp.label,
    icon: ICON_MAP[grp.iconKey] ?? <Layers className="w-4 h-4" />,
    page: grp.page,
    requiredRole: grp.requiredRole as UserRole | undefined,
    moduleId: grp.moduleId,
    children: grp.children,
  })),
}));

export function canUserAccessMenu(
  menuId: string,
  userRole: string,
  permissions: string[] = []
): boolean {
  if (userRole === 'SUPER_ADMIN') return true;
  if (menuId === 'dashboard') return true;
  if (menuId.startsWith('platform-')) return false;
  if (menuId === 'ui-foundation') return userRole === 'SUPER_ADMIN';

  // OWNER has access to all non-platform business modules
  if (userRole === 'OWNER') {
    return !menuId.startsWith('platform-');
  }

  return hasMenuCrudPermission(permissions, userRole, menuId, 'read');
}

export interface ActiveNavMeta {
  sectionId: string;
  sectionLabel: string;
  groupId: string;
  groupLabel: string;
  pageId: string;
  pageLabel: string;
  siblings: NavChild[];
}

export function findActiveNavMeta(pageId: string): ActiveNavMeta | null {
  for (const section of navSections) {
    for (const group of section.groups) {
      if (group.page === pageId) {
        return {
          sectionId: section.id,
          sectionLabel: section.label,
          groupId: group.id,
          groupLabel: group.label,
          pageId,
          pageLabel: group.label,
          siblings: [],
        };
      }
      if (group.children) {
        const matched = group.children.find((c) => c.id === pageId);
        if (matched) {
          return {
            sectionId: section.id,
            sectionLabel: section.label,
            groupId: group.id,
            groupLabel: group.label,
            pageId: matched.id,
            pageLabel: matched.label,
            siblings: group.children,
          };
        }
      }
    }
  }
  return null;
}

export function findParentGroupId(pageId: string): string | null {
  if (pageId.startsWith('bm-le-')) {
    return 'bm-02-legal-entities';
  }
  for (const section of navSections) {
    for (const group of section.groups) {
      if (group.children?.some((c) => c.id === pageId)) {
        return group.id;
      }
    }
  }
  return null;
}
