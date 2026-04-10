// Pages/role-management/role-management.component.ts

import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, Subscription, of } from 'rxjs';
import { map, catchError, take } from 'rxjs/operators';
import { AuthService } from '../../PAGES/Auth/auth.service';
import { RoleWithPermissions, PermissionCategory, PERMISSION_CATEGORIES, MenuPermission } from '../permission';
import { RolePermissionService } from '../role-permission.service';
import { CommonModule } from '@angular/common';


@Component({
  selector: 'app-role-management',
    standalone: true,
    imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './role-management.component.html',
  styleUrls: ['./role-management.component.scss']
})
export class RoleManagementComponent implements OnInit, OnDestroy {
  // Observables
  roles$: Observable<RoleWithPermissions[]>;
  permissionsByCategory$: Observable<PermissionCategory[]>;
  loading$: Observable<boolean>;

  // État des modals
  showRoleModal = false;
  showPermissionsModal = false;
  showDeleteModal = false;

  // Données sélectionnées
  selectedRole: RoleWithPermissions | null = null;
  roleToDelete: RoleWithPermissions | null = null;
  editingRole: RoleWithPermissions | null = null;

  // Permissions sélectionnées
  selectedPermissions: Set<string> = new Set<string>();
  permissionSearch = '';

  // État d'expansion
  expandedRoles: { [key: number]: boolean } = {};
  expandedCategories: { [key: string]: boolean } = {};

  // Formulaire
  roleForm: FormGroup;

  // Permissions de l'utilisateur courant
  canManageRoles = false;

  private subscriptions: Subscription[] = [];

  constructor(
    private rolePermissionService: RolePermissionService,
    private authService: AuthService,
    private fb: FormBuilder
  ) {
    this.roles$ = this.rolePermissionService.roles$;
    this.loading$ = this.rolePermissionService.loading$;
    this.permissionsByCategory$ = this.rolePermissionService.getPermissionsByCategory();

    this.roleForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      description: ['']
    });

    // Vérifier les permissions
    this.canManageRoles = this.authService.hasPermission('manage_roles') || 
                         this.authService.isAdmin();
  }

  ngOnInit(): void {
    this.loadRoles();
    this.expandDefaultCategories();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  /**
   * Charger les rôles
   */
  loadRoles(): void {
    this.rolePermissionService.getAllRoles().subscribe({
      error: (error) => {
        console.error('Erreur chargement rôles:', error);
        // Gérer l'erreur (notification, etc.)
      }
    });
  }

  /**
   * Rafraîchir les données
   */
  refreshData(): void {
    this.rolePermissionService.refreshCache();
  }

  /**
   * Ouvrir le modal de création de rôle
   */
  openCreateRoleModal(): void {
    this.editingRole = null;
    this.roleForm.reset();
    this.showRoleModal = true;
  }

  /**
   * Ouvrir le modal d'édition de rôle
   */
  editRole(role: RoleWithPermissions): void {
    this.editingRole = role;
    this.roleForm.patchValue({
      name: role.name,
      description: role.description || ''
    });
    this.showRoleModal = true;
  }

  /**
   * Fermer le modal de rôle
   */
  closeRoleModal(): void {
    this.showRoleModal = false;
    this.editingRole = null;
    this.roleForm.reset();
  }

  /**
   * Sauvegarder le rôle
   */
  saveRole(): void {
    if (this.roleForm.invalid) {
      return;
    }

    const roleData = this.roleForm.value;

    if (this.editingRole) {
      // Mise à jour
      this.rolePermissionService.updateRole(this.editingRole.id!, {
        ...roleData,
        permissionNames: this.editingRole.permissionNames
      }).subscribe({
        next: (updatedRole) => {
          console.log('✅ Rôle mis à jour:', updatedRole);
          this.closeRoleModal();
        },
        error: (error) => {
          console.error('❌ Erreur mise à jour:', error);
          // Gérer l'erreur
        }
      });
    } else {
      // Création
      this.rolePermissionService.createRole(roleData).subscribe({
        next: (newRole) => {
          console.log('✅ Rôle créé:', newRole);
          this.closeRoleModal();
        },
        error: (error) => {
          console.error('❌ Erreur création:', error);
          // Gérer l'erreur
        }
      });
    }
  }


// Dans role-management.component.ts

/**
 * Vérifie si le rôle à supprimer a des utilisateurs assignés
 */
hasUsersAssigned(): boolean {
  return !!(this.roleToDelete?.userCount && this.roleToDelete.userCount > 0);
}
/**
 * Filtrer les permissions par recherche (remplace le pipe)
 */
filterPermissions(permissions: any[], searchText: string): any[] {
  if (!permissions || !searchText) {
    return permissions;
  }

  const search = searchText.toLowerCase().trim();
  
  return permissions.filter(permission => {
    return permission.name.toLowerCase().includes(search) ||
           (permission.description && permission.description.toLowerCase().includes(search));
  });
}

  /**
   * Ouvrir le modal de gestion des permissions
   */
  managePermissions(role: RoleWithPermissions): void {
    this.selectedRole = role;
    this.selectedPermissions = new Set<string>(role.permissionNames);
    this.showPermissionsModal = true;

    // Expander toutes les catégories
    Object.keys(this.expandedCategories).forEach(key => {
      this.expandedCategories[key] = true;
    });
  }

  /**
   * Fermer le modal des permissions
   */
  closePermissionsModal(): void {
    this.showPermissionsModal = false;
    this.selectedRole = null;
    this.selectedPermissions.clear();
    this.permissionSearch = '';
  }

  /**
   * Sauvegarder les permissions
   */
  savePermissions(): void {
    if (!this.selectedRole || !this.selectedRole.id) {
      return;
    }

    // Mettre à jour le rôle avec les nouvelles permissions
    const updatedRole: RoleWithPermissions = {
      ...this.selectedRole,
      permissionNames: Array.from(this.selectedPermissions)
    };

    this.rolePermissionService.updateRole(this.selectedRole.id, updatedRole).subscribe({
      next: () => {
        console.log('✅ Permissions sauvegardées');
        this.closePermissionsModal();
      },
      error: (error) => {
        console.error('❌ Erreur sauvegarde permissions:', error);
        // Gérer l'erreur
      }
    });
  }

  /**
   * Dupliquer un rôle
   */
  duplicateRole(role: RoleWithPermissions): void {
    const duplicatedRole: Partial<RoleWithPermissions> = {
      name: `${role.name}_COPY`,
      description: `Copie de ${role.name}`,
      permissionNames: [...role.permissionNames]
    };

    this.rolePermissionService.createRole(duplicatedRole).subscribe({
      next: (newRole) => {
        console.log('✅ Rôle dupliqué:', newRole);
      },
      error: (error) => {
        console.error('❌ Erreur duplication:', error);
      }
    });
  }

  /**
   * Demander la suppression d'un rôle
   */
  deleteRole(role: RoleWithPermissions): void {
    if (role.userCount && role.userCount > 0) {
      // Notification: impossible de supprimer
      return;
    }

    this.roleToDelete = role;
    this.showDeleteModal = true;
  }

  /**
   * Confirmer la suppression
   */
  confirmDelete(): void {
    if (!this.roleToDelete || !this.roleToDelete.id) {
      return;
    }

    this.rolePermissionService.deleteRole(this.roleToDelete.id).subscribe({
      next: () => {
        console.log('✅ Rôle supprimé');
        this.closeDeleteModal();
      },
      error: (error) => {
        console.error('❌ Erreur suppression:', error);
        this.closeDeleteModal();
      }
    });
  }

  /**
   * Fermer le modal de suppression
   */
  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.roleToDelete = null;
  }

  /**
   * Fermer les modals en cliquant sur l'overlay
   */
  closeModalsOnOverlay(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      if (this.showRoleModal) this.closeRoleModal();
      if (this.showPermissionsModal) this.closePermissionsModal();
      if (this.showDeleteModal) this.closeDeleteModal();
    }
  }

  /**
   * Afficher/masquer les détails d'un rôle
   */
  togglePermissionDetails(role: RoleWithPermissions): void {
    const roleId = role.id || 0;
    this.expandedRoles[roleId] = !this.expandedRoles[roleId];
  }

  /**
   * Afficher/masquer une catégorie
   */
  toggleCategory(categoryName: string): void {
    this.expandedCategories[categoryName] = !this.expandedCategories[categoryName];
  }

  /**
   * Sélectionner/déselectionner une permission
   */
  togglePermission(permissionName: string, event: any): void {
    if (event.target.checked) {
      this.selectedPermissions.add(permissionName);
    } else {
      this.selectedPermissions.delete(permissionName);
    }
  }

  /**
   * Vérifier si une permission est sélectionnée
   */
  isPermissionSelected(permissionName: string): boolean {
    return this.selectedPermissions.has(permissionName);
  }

  /**
   * Sélectionner toutes les permissions
   */
  selectAllPermissions(): void {
    this.permissionsByCategory$.pipe(take(1)).subscribe(categories => {
      categories.forEach(category => {
        category.permissions.forEach(perm => {
          this.selectedPermissions.add(perm.name);
        });
      });
    });
  }

  /**
   * Désélectionner toutes les permissions
   */
  deselectAllPermissions(): void {
    this.selectedPermissions.clear();
  }

  /**
   * Sélectionner toutes les permissions d'une catégorie
   */
  selectCategoryPermissions(categoryName: string, event: MouseEvent): void {
    event.stopPropagation();

    this.permissionsByCategory$.pipe(take(1)).subscribe(categories => {
      const category = categories.find(c => c.name === categoryName);
      if (category) {
        category.permissions.forEach(perm => {
          this.selectedPermissions.add(perm.name);
        });
      }
    });
  }

  /**
   * Obtenir le nombre de permissions sélectionnées dans une catégorie
   */
  getCategorySelectedCount(categoryName: string): number {
    let count = 0;
    this.permissionsByCategory$.pipe(take(1)).subscribe(categories => {
      const category = categories.find(c => c.name === categoryName);
      if (category) {
        count = category.permissions.filter(p => this.selectedPermissions.has(p.name)).length;
      }
    });
    return count;
  }

  /**
   * Obtenir les permissions par catégorie pour un rôle
   */
  getPermissionsByCategory(permissionNames: string[]): Array<{ category: string, permissions: string[] }> {
    const result: Array<{ category: string, permissions: string[] }> = [];

    PERMISSION_CATEGORIES.forEach(category => {
      const categoryPerms = category.permissions
        .map(p => p.name)
        .filter(name => permissionNames.includes(name));

      if (categoryPerms.length > 0) {
        result.push({
          category: category.displayName,
          permissions: categoryPerms
        });
      }
    });

    // Ajouter les permissions qui n'ont pas de catégorie
    const uncategorized = permissionNames.filter(name => {
      return !PERMISSION_CATEGORIES.some(cat => 
        cat.permissions.some(p => p.name === name)
      );
    });

    if (uncategorized.length > 0) {
      result.push({
        category: 'Autres',
        permissions: uncategorized
      });
    }

    return result;
  }

  /**
   * Obtenir les menus accessibles pour un ensemble de permissions
   */
  getAccessibleMenus(permissionNames: string[]): MenuPermission[] {
    return this.rolePermissionService.getAccessibleMenus(permissionNames);
  }

  /**
   * Obtenir le nom affichable d'une permission
   */
  getPermissionDisplayName(permissionName: string): string {
    // Chercher dans les catégories
    for (const category of PERMISSION_CATEGORIES) {
      const perm = category.permissions.find(p => p.name === permissionName);
      if (perm?.description) {
        return perm.description;
      }
    }

    // Fallback: formater le nom
    return permissionName
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, l => l.toUpperCase());
  }

  /**
   * Obtenir la classe CSS du badge de rôle
   */
  getRoleBadgeClass(roleName: string): string {
    switch (roleName) {
      case 'ADMIN': return 'badge-danger';
      case 'DGAP': return 'badge-primary';
      case 'DSL': return 'badge-success';
      case 'CE': return 'badge-warning';
      case 'USER': return 'badge-info';
      case 'SUPPORT': return 'badge-secondary';
      default: return 'badge-light';
    }
  }

  /**
   * Expandre les catégories par défaut
   */
  private expandDefaultCategories(): void {
    PERMISSION_CATEGORIES.forEach(category => {
      this.expandedCategories[category.name] = true;
    });
  }
}