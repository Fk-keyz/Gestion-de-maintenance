// Service/role-permission.service.ts

import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, of, throwError } from 'rxjs';
import { map, catchError, tap, finalize } from 'rxjs/operators';
import { environment } from '../../../environments/environment.prod';
import { TokenService } from '../PAGES/Auth/token.service';
import { RoleWithPermissions, Permission, PERMISSION_CATEGORIES, PermissionCategory, RolePermissionDTO, MenuPermission } from './permission';


@Injectable({
  providedIn: 'root'
})
export class RolePermissionService {
  private API_URL = environment.apiUrl;
  private rolesSubject = new BehaviorSubject<RoleWithPermissions[]>([]);
  public roles$ = this.rolesSubject.asObservable();
  private loadingSubject = new BehaviorSubject<boolean>(false);
  public loading$ = this.loadingSubject.asObservable();

  // Cache des permissions
  private permissionsCache: Permission[] = [];
  private permissionsLoaded = false;

  constructor(
    private http: HttpClient,
    private tokenService: TokenService
  ) {
    console.log('🚀 RolePermissionService initialisé');
  }

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    return new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`
    });
  }

  private setLoading(loading: boolean): void {
    this.loadingSubject.next(loading);
  }

  // ========== GESTION DES PERMISSIONS ==========

  /**
   * Récupérer toutes les permissions disponibles
   */
  getAllPermissions(): Observable<Permission[]> {
    if (this.permissionsLoaded && this.permissionsCache.length > 0) {
      return of(this.permissionsCache);
    }

    this.setLoading(true);
    console.log('📥 Récupération des permissions...');

    // Essayer d'abord l'API
    return this.http.get<any>(`${this.API_URL}/permissions`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const permissions = this.extractPermissionsFromResponse(response.body);
        this.permissionsCache = permissions;
        this.permissionsLoaded = true;
        console.log(`✅ ${permissions.length} permissions récupérées depuis l'API`);
        return permissions;
      }),
      catchError(error => {
        console.warn('⚠️ API permissions non disponible, utilisation des permissions statiques');
        // Fallback sur les permissions statiques
        const staticPermissions = this.getStaticPermissions();
        this.permissionsCache = staticPermissions;
        this.permissionsLoaded = true;
        return of(staticPermissions);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Extraire les permissions de la réponse API
   */
  private extractPermissionsFromResponse(response: any): Permission[] {
    if (Array.isArray(response)) {
      return response.map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        category: p.category
      }));
    }

    if (response?.data && Array.isArray(response.data)) {
      return response.data.map((p: any) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        category: p.category
      }));
    }

    // Fallback sur les permissions statiques
    return this.getStaticPermissions();
  }

  /**
   * Obtenir les permissions statiques (fallback)
   */
  private getStaticPermissions(): Permission[] {
    const permissions: Permission[] = [];
    PERMISSION_CATEGORIES.forEach(category => {
      category.permissions.forEach(perm => {
        permissions.push({
          ...perm,
          category: category.name
        });
      });
    });
    return permissions;
  }

  /**
   * Récupérer les permissions par catégorie
   */
  getPermissionsByCategory(): Observable<PermissionCategory[]> {
    return this.getAllPermissions().pipe(
      map(permissions => {
        // Organiser les permissions par catégorie
        const categories: { [key: string]: Permission[] } = {};

        permissions.forEach(perm => {
          const cat = perm.category || 'AUTRE';
          if (!categories[cat]) {
            categories[cat] = [];
          }
          categories[cat].push(perm);
        });

        // Créer les catégories avec leurs permissions
        const result: PermissionCategory[] = [];

        // Utiliser d'abord les catégories prédéfinies
        PERMISSION_CATEGORIES.forEach(pc => {
          const perms = categories[pc.name] || [];
          result.push({
            ...pc,
            permissions: perms.length > 0 ? perms : pc.permissions
          });
          delete categories[pc.name];
        });

        // Ajouter les catégories restantes
        Object.keys(categories).forEach(key => {
          if (categories[key].length > 0) {
            result.push({
              name: key,
              displayName: this.formatCategoryName(key),
              permissions: categories[key]
            });
          }
        });

        return result;
      })
    );
  }

  /**
   * Formater un nom de catégorie
   */
  private formatCategoryName(name: string): string {
    return name.toLowerCase()
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  // ========== GESTION DES RÔLES ==========

  /**
   * Récupérer tous les rôles
   */
  getAllRoles(): Observable<RoleWithPermissions[]> {
    this.setLoading(true);
    console.log('📥 Récupération des rôles...');

    return this.http.get<any>(`${this.API_URL}/roles`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const roles = this.extractRolesFromResponse(response.body);
        this.rolesSubject.next(roles);
        console.log(`✅ ${roles.length} rôles récupérés`);
        return roles;
      }),
      catchError(error => {
        console.error('❌ Erreur récupération rôles:', error);
        // Fallback sur les rôles statiques
        const staticRoles = this.getStaticRoles();
        this.rolesSubject.next(staticRoles);
        return of(staticRoles);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Extraire les rôles de la réponse API
   */
  private extractRolesFromResponse(response: any): RoleWithPermissions[] {
    if (Array.isArray(response)) {
      return response.map(role => ({
        id: role.id,
        name: role.name,
        description: role.description,
        permissionNames: role.permissions?.map((p: any) => p.name) || [],
        userCount: role.userCount || 0,
        createdAt: role.createdAt ? new Date(role.createdAt) : undefined,
        updatedAt: role.updatedAt ? new Date(role.updatedAt) : undefined
      }));
    }

    if (response?.data && Array.isArray(response.data)) {
      return response.data.map((role: any) => ({
        id: role.id,
        name: role.name,
        description: role.description,
        permissionNames: role.permissions?.map((p: any) => p.name) || [],
        userCount: role.userCount || 0,
        createdAt: role.createdAt ? new Date(role.createdAt) : undefined,
        updatedAt: role.updatedAt ? new Date(role.updatedAt) : undefined
      }));
    }

    return this.getStaticRoles();
  }

  /**
   * Obtenir les rôles statiques (fallback)
   */
  private getStaticRoles(): RoleWithPermissions[] {
    return [
      {
        id: 1,
        name: 'ADMIN',
        description: 'Administrateur système - Accès complet',
        permissionNames: this.getAllPermissionNames(),
        userCount: 1
      },
      {
        id: 2,
        name: 'DGAP',
        description: 'Directeur Général Adjoint Planification',
        permissionNames: [
          'view_dashboard', 'manage_filiales', 'manage_sfd', 'manage_agences',
          'manage_prestations', 'view_reports', 'manage_profile', 'manage_solutions',
          'manage_villes', 'manage_pays', 'manage_types', 'manage_categories',
          'manage_acteurs', 'manage_statuts', 'manage_typeRapports',
          'manage_adurgences', 'view_realisations'
        ],
        userCount: 0
      },
      {
        id: 3,
        name: 'DSL',
        description: 'Directeur Secteur Logistique',
        permissionNames: [
          'view_dashboard', 'manage_filiales', 'manage_sfd', 'manage_agences',
          'manage_prestations', 'view_reports', 'manage_profile', 'manage_solutions',
          'manage_villes', 'manage_pays', 'manage_types', 'manage_categories',
          'manage_acteurs', 'manage_statuts', 'manage_typeRapports',
          'manage_adurgences', 'view_realisations'
        ],
        userCount: 0
      },
      {
        id: 4,
        name: 'CE',
        description: "Chef d'équipe",
        permissionNames: [
          'view_dashboard', 'manage_sfd', 'manage_agences', 'manage_prestations',
          'manage_users', 'manage_profile', 'manage_solutions', 'manage_villes',
          'manage_pays', 'manage_types', 'manage_categories', 'manage_acteurs',
          'manage_statuts', 'manage_urgences', 'manage_typeRapports', 'view_realisations'
        ],
        userCount: 0
      },
      {
        id: 5,
        name: 'USER',
        description: 'Utilisateur standard',
        permissionNames: [
          'view_dashboard', 'manage_profile', 'manage_categories',
          'manage_acteurs', 'manage_statuts', 'manage_typeRapports'
        ],
        userCount: 0
      },
      {
        id: 6,
        name: 'SUPPORT',
        description: 'Support technique',
        permissionNames: [
          'view_dashboard', 'manage_agences', 'manage_prestations',
          'manage_users', 'manage_profile', 'manage_solutions',
          'manage_villes', 'manage_pays', 'manage_types', 'manage_categories',
          'manage_acteurs', 'manage_statuts', 'manage_typeRapports', 'view_realisations'
        ],
        userCount: 0
      }
    ];
  }

  /**
   * Obtenir tous les noms de permissions
   */
  private getAllPermissionNames(): string[] {
    const names: string[] = [];
    PERMISSION_CATEGORIES.forEach(category => {
      category.permissions.forEach(perm => {
        names.push(perm.name);
      });
    });
    return names;
  }

  /**
   * Récupérer un rôle par son ID
   */
  getRoleById(id: number): Observable<RoleWithPermissions> {
    this.setLoading(true);

    return this.http.get<any>(`${this.API_URL}/roles/${id}`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const role = response.body;
        return {
          id: role.id,
          name: role.name,
          description: role.description,
          permissionNames: role.permissions?.map((p: any) => p.name) || [],
          userCount: role.userCount || 0,
          createdAt: role.createdAt ? new Date(role.createdAt) : undefined,
          updatedAt: role.updatedAt ? new Date(role.updatedAt) : undefined
        };
      }),
      catchError(error => {
        console.error(`❌ Erreur récupération rôle ${id}:`, error);
        // Chercher dans les rôles statiques
        const staticRole = this.getStaticRoles().find(r => r.id === id);
        if (staticRole) {
          return of(staticRole);
        }
        return throwError(() => error);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Créer un nouveau rôle
   */
  createRole(role: Partial<RoleWithPermissions>): Observable<RoleWithPermissions> {
    this.setLoading(true);

    const roleData = {
      name: role.name,
      description: role.description,
      permissions: role.permissionNames || []
    };

    console.log('📤 Création rôle:', roleData);

    return this.http.post<any>(`${this.API_URL}/roles`, roleData, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const newRole = response.body;
        const roleWithPermissions: RoleWithPermissions = {
          id: newRole.id,
          name: newRole.name,
          description: newRole.description,
          permissionNames: newRole.permissions?.map((p: any) => p.name) || [],
          userCount: 0,
          createdAt: new Date(),
          updatedAt: new Date()
        };

        // Mettre à jour le cache
        const currentRoles = this.rolesSubject.value;
        this.rolesSubject.next([...currentRoles, roleWithPermissions]);

        console.log('✅ Rôle créé avec succès');
        return roleWithPermissions;
      }),
      catchError(error => {
        console.error('❌ Erreur création rôle:', error);
        return throwError(() => error);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Mettre à jour un rôle
   */
  updateRole(id: number, role: Partial<RoleWithPermissions>): Observable<RoleWithPermissions> {
    this.setLoading(true);

    const roleData = {
      name: role.name,
      description: role.description,
      permissions: role.permissionNames || []
    };

    console.log('📤 Mise à jour rôle:', id, roleData);

    return this.http.put<any>(`${this.API_URL}/roles/${id}`, roleData, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const updatedRole = response.body;
        const roleWithPermissions: RoleWithPermissions = {
          id: updatedRole.id,
          name: updatedRole.name,
          description: updatedRole.description,
          permissionNames: updatedRole.permissions?.map((p: any) => p.name) || [],
          userCount: role.userCount || 0,
          createdAt: role.createdAt,
          updatedAt: new Date()
        };

        // Mettre à jour le cache
        const currentRoles = this.rolesSubject.value;
        const index = currentRoles.findIndex(r => r.id === id);
        if (index !== -1) {
          currentRoles[index] = roleWithPermissions;
          this.rolesSubject.next([...currentRoles]);
        }

        console.log('✅ Rôle mis à jour avec succès');
        return roleWithPermissions;
      }),
      catchError(error => {
        console.error('❌ Erreur mise à jour rôle:', error);
        return throwError(() => error);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Supprimer un rôle
   */
  deleteRole(id: number): Observable<any> {
    this.setLoading(true);

    console.log('🗑️ Suppression rôle:', id);

    return this.http.delete<any>(`${this.API_URL}/roles/${id}`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        // Mettre à jour le cache
        const currentRoles = this.rolesSubject.value;
        this.rolesSubject.next(currentRoles.filter(r => r.id !== id));

        console.log('✅ Rôle supprimé avec succès');
        return response.body || { success: true };
      }),
      catchError(error => {
        console.error('❌ Erreur suppression rôle:', error);
        return throwError(() => error);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  /**
   * Assigner des permissions à un rôle
   */
  assignPermissionsToRole(roleId: number, permissionIds: number[]): Observable<any> {
    this.setLoading(true);

    const data: RolePermissionDTO = {
      roleId,
      permissionIds
    };

    return this.http.post<any>(`${this.API_URL}/roles/${roleId}/permissions`, data, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        console.log('✅ Permissions assignées avec succès');
        return response.body;
      }),
      catchError(error => {
        console.error('❌ Erreur assignation permissions:', error);
        return throwError(() => error);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  // ========== UTILITAIRES ==========

  /**
   * Vérifier si l'utilisateur actuel peut gérer les rôles
   */
  canManageRoles(): boolean {
    // À adapter selon votre logique d'authentification
    return true; // Temporaire
  }

  /**
   * Obtenir les menus disponibles pour un ensemble de permissions
   */
  getAccessibleMenus(permissions: string[]): MenuPermission[] {
    const menus: MenuPermission[] = [];
    
    PERMISSION_CATEGORIES.forEach(category => {
      if (category.menus) {
        category.menus.forEach(menu => {
          // Vérifier si l'utilisateur a au moins une des permissions requises
          const hasAccess = menu.requiredPermissions.some(perm => 
            permissions.includes(perm)
          );
          
          if (hasAccess) {
            menus.push(menu);
          }
        });
      }
    });

    return menus;
  }

  /**
   * Obtenir les routes accessibles pour un rôle
   */
  getAccessibleRoutes(roleName: string): string[] {
    const roleRoutes: { [key: string]: string[] } = {
      'ADMIN': ['/accueil/dashboard', '/accueil/filial', '/accueil/client', '/accueil/agence', 
                '/accueil/prestation', '/accueil/solution', '/accueil/ville', '/accueil/pays', 
                '/accueil/type', '/accueil/rapport', '/accueil/realisation', '/accueil/utilisateur', 
                '/accueil/profile', '/accueil/parametre', '/accueil/categorie', '/accueil/acteur', 
                '/accueil/statut', '/accueil/urgence', '/accueil/adurgence', '/accueil/typeRapport'],
      'DGAP': ['/accueil/dashboard', '/accueil/filial', '/accueil/client', '/accueil/agence', 
               '/accueil/prestation', '/accueil/solution', '/accueil/ville', '/accueil/pays', 
               '/accueil/type', '/accueil/rapport', '/accueil/realisation', '/accueil/profile', 
               '/accueil/parametre', '/accueil/categorie', '/accueil/acteur', '/accueil/statut', 
               '/accueil/adurgence', '/accueil/typeRapport'],
      'DSL': ['/accueil/dashboard', '/accueil/filial', '/accueil/client', '/accueil/agence', 
              '/accueil/prestation', '/accueil/solution', '/accueil/ville', '/accueil/pays', 
              '/accueil/type', '/accueil/rapport', '/accueil/realisation', '/accueil/profile', 
              '/accueil/parametre', '/accueil/categorie', '/accueil/acteur', '/accueil/statut', 
              '/accueil/adurgence', '/accueil/typeRapport'],
      'CE': ['/accueil/dashboard', '/accueil/client', '/accueil/agence', '/accueil/prestation', 
             '/accueil/realisation', '/accueil/profile', '/accueil/parametre', '/accueil/categorie', 
             '/accueil/acteur', '/accueil/statut', '/accueil/urgence', '/accueil/typeRapport'],
      'USER': ['/accueil/dashboard', '/accueil/profile', '/accueil/categorie', '/accueil/acteur', 
               '/accueil/statut', '/accueil/typeRapport'],
      'SUPPORT': ['/accueil/dashboard', '/accueil/agence', '/accueil/prestation', '/accueil/realisation', 
                  '/accueil/profile', '/accueil/parametre', '/accueil/categorie', '/accueil/acteur', 
                  '/accueil/statut', '/accueil/typeRapport']
    };

    return roleRoutes[roleName] || ['/accueil/dashboard', '/accueil/profile'];
  }

  /**
   * Rafraîchir le cache
   */
  refreshCache(): void {
    this.permissionsLoaded = false;
    this.permissionsCache = [];
    this.getAllRoles().subscribe();
  }
}