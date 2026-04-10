import { RapportComponent } from './../rapport/rapport.component';
import { AnnulerComponent } from './../annuler/annuler.component';
import { EmailConfiguration } from './../../EmailConfiguration/email-configuration';
import { Injectable } from '@angular/core';
import { Router, CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  private debugMode = false;

  constructor(
    private authService: AuthService,
    private tokenService: TokenService,
    private router: Router
  ) {
    console.log('🚀 AuthGuard initialisé');
  }

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {

    this.logDebug('🔐 AuthGuard - Vérification accès à:', state.url);

    // 1. Vérifier si le token existe
    const token = this.tokenService.getToken();
    this.logDebug('   - Token présent:', !!token);

    if (!token) {
      this.logDebug('❌ AuthGuard: Pas de token, redirection vers login');
      return this.redirectToLogin(state.url);
    }

    // 2. Vérifier si le token est expiré
    const isTokenExpired = this.tokenService.isTokenExpired();
    this.logDebug('   - Token expiré:', isTokenExpired);

    if (isTokenExpired) {
      this.logDebug('⚠️ AuthGuard: Token expiré, déconnexion et redirection');
      this.authService.logout();
      return this.redirectToLogin(state.url);
    }

    // 3. Vérifier l'authentification via le service
    const isAuthenticated = this.authService.isAuthenticated();
    this.logDebug('   - Authentifié:', isAuthenticated);

    if (!isAuthenticated) {
      this.logDebug('❌ AuthGuard: Non authentifié, redirection vers login');
      return this.redirectToLogin(state.url);
    }

    // 4. Vérifier si l'utilisateur est chargé
    const currentUser = this.authService.getCurrentUser();
    this.logDebug('   - Utilisateur chargé:', !!currentUser);
    this.logDebug('   - Rôle utilisateur:', currentUser?.roles);

    if (!currentUser) {
      this.logDebug('⚠️ AuthGuard: Aucun utilisateur chargé, redirection vers login');
      return this.redirectToLogin(state.url);
    }

    // 5. Vérifier si le compte est activé - CORRECTION ICI
    if (currentUser.enable === false) {
      this.logDebug('🔴 AuthGuard: Compte désactivé, redirection vers page de désactivation');
      this.router.navigate(['/compte-desactive']);
      return false;
    }

    // 6. Vérifier les permissions de la route si spécifiées
    if (route.data && route.data['roles']) {
      const requiredRoles: string[] = route.data['roles'];
      const userRole = currentUser.roles || '';

      this.logDebug('   - Rôle requis:', requiredRoles);
      this.logDebug('   - Rôle utilisateur:', userRole);

      if (!requiredRoles.includes(userRole)) {
        this.logDebug(`🚫 AuthGuard: Accès refusé - Rôle ${userRole} non autorisé`);

        // Rediriger vers page accès refusé ou dashboard
        const redirectUrl = this.getAccessDeniedRedirect();
        return this.router.createUrlTree([redirectUrl]);
      }
    }

    // 7. Vérification supplémentaire pour certaines routes sensibles
    if (this.isSensitiveRoute(state.url)) {
      const hasAccess = this.checkSensitiveRouteAccess(state.url, currentUser);
      if (!hasAccess) {
        return this.router.createUrlTree(['/accueil/access-denied']);
      }
    }

    this.logDebug('✅ AuthGuard: Accès autorisé à', state.url);
    return true;
  }

  private redirectToLogin(returnUrl: string): UrlTree {
    // Nettoyer l'URL pour éviter les boucles de redirection
    const cleanUrl = returnUrl.split('?')[0];

    // Éviter de rediriger vers login depuis login
    if (cleanUrl.includes('/login')) {
      return this.router.createUrlTree(['/login']);
    }

    return this.router.createUrlTree(['/login'], {
      queryParams: {
        returnUrl: cleanUrl,
        reason: 'auth_required'
      }
    });
  }

  private isSensitiveRoute(url: string): boolean {
    const sensitiveRoutes = [
      '/accueil/permission',
      '/accueil/notification',
      '/accueil/parametre',
      '/accueil/users',
    ];

    return sensitiveRoutes.some(route => url.includes(route));
  }

  private checkSensitiveRouteAccess(url: string, user: any): boolean {
    const userRole = user.roles || '';

    // Routes réservées aux administrateurs
    if (url.includes('/accueil/permission') ||
      url.includes('/accueil/notification') ||
      url.includes('/accueil/users')) {
      return userRole === 'ADMIN';
    }

    // Routes pour administrateurs et DGAP
    if (url.includes('/accueil/parametre')) {
      return ['ADMIN', 'DGAP'].includes(userRole);
    }

    return true;
  }

  private getAccessDeniedRedirect(): string {
    const user = this.authService.getCurrentUser();
    const role = user?.roles || '';

    switch (role) {
      case 'ADMIN':
      case 'DGAP':
        return '/accueil/dashboard';
      case 'DSL':
        return '/accueil/prestation';
      case 'CE':
      case 'SUPPORT':
        return '/accueil/prestation';
      default:
        return '/accueil/dashboard';
    }
  }

  canAccessRoute(routePath: string): Observable<boolean> {
    this.logDebug('🔍 Vérification accès route:', routePath);

    const fakeSnapshot: RouterStateSnapshot = {
      url: routePath,
      root: {} as any
    };

    const routeSnapshot = new ActivatedRouteSnapshot();

    const routeData = this.getRouteData(routePath);
    if (routeData.roles) {
      routeSnapshot.data = { roles: routeData.roles };
    }

    return of(this.canActivate(routeSnapshot, fakeSnapshot)).pipe(
      map(result => {
        if (result instanceof UrlTree) {
          return false;
        }
        return !!result;
      }),
      catchError(error => {
        console.error('❌ Erreur vérification accès route:', error);
        return of(false);
      })
    );
  }

  canLoadComponent(componentName: string): boolean {
    this.logDebug('🔍 Vérification accès composant:', componentName);

    const user = this.authService.getCurrentUser();
    if (!user) {
      this.logDebug('   - Aucun utilisateur trouvé');
      return false;
    }

    const userRole = user.roles || '';
    const allowedRoles = this.getComponentPermissions(componentName);

    this.logDebug(`   - Rôle utilisateur: ${userRole}`);
    this.logDebug(`   - Rôles autorisés: ${allowedRoles.join(', ')}`);

    if (allowedRoles.length === 0) {
      this.logDebug(`⚠️ Aucune restriction définie pour ${componentName}, accès autorisé`);
      return true;
    }

    const hasAccess = allowedRoles.includes(userRole);
    this.logDebug(`   - Accès ${componentName}: ${hasAccess ? '✅' : '❌'}`);

    if (!hasAccess) {
      this.logDebug(`🚫 Accès refusé au composant ${componentName} pour le rôle ${userRole}`);
    }

    return hasAccess;
  }

  private getRouteData(routePath: string): { roles?: string[] } {
    const routePermissions: { [key: string]: { roles: string[] } } = {
      '/accueil/dashboard': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'] },
      '/accueil/filial': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/client': { roles: ['ADMIN', 'DGAP', 'CE', 'DSL'] },
      '/accueil/agence': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/prestation': { roles: ['ADMIN', 'CE', 'DSL', 'SUPPORT', 'DGAP'] },
      '/accueil/solution': { roles: ['ADMIN', 'DGAP'] },
      '/accueil/ville': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/pays': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/type': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/rapport': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/annuler': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/realisation': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'] },
      '/accueil/permission': { roles: ['ADMIN'] },
      '/accueil/notification': { roles: ['ADMIN'] },
      '/accueil/profil': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'] },
      '/accueil/parametre': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'] },
      '/accueil/categorie': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'] },
      '/accueil/acteur': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'] },
      '/accueil/statut': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT', 'DSL'] },
      '/accueil/urgence': { roles: ['ADMIN', 'CE', 'SUPPORT','DSL','DGAP'] },
      '/accueil/adurgence': { roles: ['ADMIN', 'DGAP', 'DSL'] },
      '/accueil/typeRapport': { roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'] },
      '/accueil/roles': { roles: ['ADMIN'] },
      '/accueil/mails': { roles: ['ADMIN'] },
      '/accueil/users': { roles: ['ADMIN','DSL'] },

    };

    return routePermissions[routePath] || {};
  }

  private getComponentPermissions(componentName: string): string[] {
    const componentPermissions: { [key: string]: string[] } = {
      'DashboardComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
      'FilialComponent': ['ADMIN', 'DGAP', 'DSL'],
      'ClientComponent': ['ADMIN', 'DGAP', 'DSL'],
      'AgenceComponent': ['ADMIN', 'DGAP', 'DSL'],
      'PrestationComponent': ['ADMIN', 'CE', 'DSL', 'SUPPORT', 'DGAP'],
      'SolutionComponent': ['ADMIN', 'DGAP', 'DSL'],
      'VilleComponent': ['ADMIN', 'DGAP', 'DSL'],
      'PaysComponent': ['ADMIN', 'DGAP', 'DSL'],
      'TypeComponent': ['ADMIN', 'DGAP', 'DSL'],
      'RapportComponent': ['ADMIN', 'DGAP', 'DSL'],
      'AnnulerComponent': ['ADMIN', 'DGAP', 'DSL'],
      'RealisationComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
      'PermissionComponent': ['ADMIN'],
      'NotificationComponent': ['ADMIN'],
      'ProfilComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
      'ParametreComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
      'ProfileComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
      'CategorieComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
      'ActeurComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
      'StatutComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
      'UrgenceComponent': ['ADMIN', 'CE', 'SUPPORT','DSL','DGAP'],
      'ADurgenceComponent': ['ADMIN', 'DGAP', 'DSL'],
      'TypeRapportComponent': ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
      'SignUPComponent': ['ADMIN', 'DSL'],
      'EmailConfiguration': ['ADMIN'],
      'RolesPermissionsComponent': ['ADMIN'],
    };

    return componentPermissions[componentName] || [];
  }

  private logDebug(...args: any[]): void {
    if (this.debugMode) {
      console.log(...args);
    }
  }

  toggleDebugMode(): void {
    this.debugMode = !this.debugMode;
    console.log(`🔧 Debug mode: ${this.debugMode ? 'ON' : 'OFF'}`);
  }

  debugAuthStatus(): void {
    console.log('=== DEBUG AUTH GUARD ===');
    console.log('1. Token présent:', !!this.tokenService.getToken());
    console.log('2. Token expiré:', this.tokenService.isTokenExpired());
    console.log('3. Token expiré dans (minutes):', this.tokenService.getTokenExpirationInMinutes());
    console.log('4. Utilisateur courant:', this.authService.getCurrentUser());
    console.log('5. Rôle:', this.authService.getUserRole());
    console.log('6. Compte activé:', this.authService.getCurrentUser()?.enable !== false);
    console.log('7. Authentifié:', this.authService.isAuthenticated());
    console.log('8. URL actuelle:', this.router.url);
    console.log('9. Est admin?:', this.authService.isAdmin());
    console.log('=== FIN DEBUG ===');
  }

  checkConnectionStatus(): { connected: boolean; message: string } {
    const token = this.tokenService.getToken();
    const isExpired = this.tokenService.isTokenExpired();
    const user = this.authService.getCurrentUser();

    if (!token) {
      return { connected: false, message: 'Non connecté - Token manquant' };
    }

    if (isExpired) {
      return { connected: false, message: 'Session expirée' };
    }

    if (!user) {
      return { connected: false, message: 'Utilisateur non chargé' };
    }

    return {
      connected: true,
      message: `Connecté en tant que ${user.nom || user.username} (${user.roles})`
    };
  }
}