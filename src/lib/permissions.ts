export type CrudAction = 'create' | 'read' | 'update' | 'delete';

export interface MenuCrudPermissions {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  isReadOnly: boolean;
}

export function hasMenuCrudPermission(
  permissions: string[] | undefined,
  userRole: string,
  menuId: string,
  action: CrudAction
): boolean {
  if (userRole === 'SUPER_ADMIN') return true;
  if (userRole === 'OWNER' && !menuId.startsWith('platform-') && menuId !== 'ui-foundation') {
    return true;
  }
  const list = Array.isArray(permissions) ? permissions : [];
  if (list.includes(`menu:${menuId}:${action}`)) return true;

  if (action === 'read') {
    return (
      list.includes(`menu:${menuId}:create`) ||
      list.includes(`menu:${menuId}:update`) ||
      list.includes(`menu:${menuId}:delete`) ||
      list.includes(`menu:${menuId}:access`)
    );
  }
  return false;
}

export function getMenuCrudPermissions(
  permissions: string[] | undefined,
  userRole: string,
  menuId: string
): MenuCrudPermissions {
  const canCreate = hasMenuCrudPermission(permissions, userRole, menuId, 'create');
  const canUpdate = hasMenuCrudPermission(permissions, userRole, menuId, 'update');
  const canDelete = hasMenuCrudPermission(permissions, userRole, menuId, 'delete');
  const canRead =
    hasMenuCrudPermission(permissions, userRole, menuId, 'read') ||
    canCreate ||
    canUpdate ||
    canDelete;

  return {
    canCreate,
    canRead,
    canUpdate,
    canDelete,
    isReadOnly: canRead && !canCreate && !canUpdate && !canDelete,
  };
}

export function combineMenuCrudPermissions(
  permissions: string[] | undefined,
  userRole: string,
  menuIds: string[]
): MenuCrudPermissions {
  const results = menuIds.map((id) => getMenuCrudPermissions(permissions, userRole, id));
  const canCreate = results.some((r) => r.canCreate);
  const canUpdate = results.some((r) => r.canUpdate);
  const canDelete = results.some((r) => r.canDelete);
  const canRead = results.some((r) => r.canRead) || canCreate || canUpdate || canDelete;
  return {
    canCreate,
    canRead,
    canUpdate,
    canDelete,
    isReadOnly: canRead && !canCreate && !canUpdate && !canDelete,
  };
}
