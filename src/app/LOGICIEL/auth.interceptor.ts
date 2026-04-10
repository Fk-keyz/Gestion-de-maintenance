// Auth/auth.interceptor.ts
import { Injectable } from '@angular/core';
import { HttpEvent, HttpInterceptor, HttpHandler, HttpRequest, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService } from './PAGES/Auth/auth.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  
  // URLs qui ne nécessitent pas de token
  private excludedUrls = [
    '/api/v1/login',
    '/api/v1/register',
    '/api/v1/refresh-token',
    '/api/auth/',
    '/assets/'
  ];

  constructor(
    private authService: AuthService,
    private router: Router
  ) {
    console.log('🛡️ AuthInterceptor initialisé');
  }

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    console.log('🔗 Intercepting request:', req.url);
    
    // Vérifier si l'URL doit être exclue
    if (this.isExcludedUrl(req.url)) {
      console.log('   - URL exclue, pas de token');
      return next.handle(req);
    }

    // Récupérer le token
    const token = this.authService.tokenService.getToken();
    
    if (token) {
      // Vérifier si le token n'est pas expiré
      if (this.authService.tokenService.isTokenExpired()) {
        console.log('⚠️ Token expiré, tentative de rafraîchissement...');
        
        const refreshToken = this.authService.tokenService.getRefreshToken();
        if (refreshToken) {
          // Note: Vous devez implémenter refreshToken() dans AuthService
          return this.handleExpiredToken(req, next, refreshToken);
        } else {
          console.log('❌ Pas de refresh token disponible, déconnexion');
          this.handleUnauthorized();
          return throwError(() => new Error('Token expiré'));
        }
      }
      
      console.log('✅ Token valide, ajout à la requête');
      
      // Cloner la requête et ajouter le header Authorization
      const authReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });
      
      return next.handle(authReq).pipe(
        catchError((error: HttpErrorResponse) => {
          console.log('❌ Erreur HTTP dans interceptor:', error.status, error.statusText);
          return this.handleError(error, req, next);
        })
      );
    } else {
      console.log('❌ Pas de token disponible');
      
      // Si c'est une URL protégée et qu'on n'a pas de token, rediriger
      if (!this.isExcludedUrl(req.url)) {
        console.log('   - URL protégée sans token, redirection vers login');
        this.handleUnauthorized();
        return throwError(() => new Error('No token available'));
      }
      
      return next.handle(req);
    }
  }

  private isExcludedUrl(url: string): boolean {
    return this.excludedUrls.some(excludedUrl => url.includes(excludedUrl));
  }

  private handleExpiredToken(req: HttpRequest<any>, next: HttpHandler, refreshToken: string): Observable<HttpEvent<any>> {
    // Note: Implémentez refreshToken() dans votre AuthService
    // return this.authService.refreshToken(refreshToken).pipe(
    switchMap(() => {
     const newToken = this.authService.tokenService.getToken();
         const newReq = req.clone({
           setHeaders: { Authorization: `Bearer ${newToken}` }
         });
         return next.handle(newReq);
       }),
       catchError((error) => {
        this.handleUnauthorized();
        return throwError(() => error);
      })
     
    // Pour l'instant, déconnecter simplement
    this.handleUnauthorized();
    return throwError(() => new Error('Token expiré, veuillez vous reconnecter'));
  }

  private handleError(error: HttpErrorResponse, req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    console.log('🔄 Gestion d\'erreur dans interceptor:', error.status);
    
    // Erreur 401 Unauthorized
    if (error.status === 401) {
      console.log('🔐 Erreur 401 - Non autorisé');
      this.handleUnauthorized();
      
      // Si c'est une requête de login, ne pas rediriger
      if (req.url.includes('/login')) {
        return throwError(() => error);
      }
    }
    
    // Erreur 403 Forbidden
    if (error.status === 403) {
      console.log('🚫 Erreur 403 - Accès refusé');
      
      // Rediriger vers une page d'accès refusé si vous en avez une
      // Sinon, rediriger vers le dashboard
      this.router.navigate(['/accueil/dashboard'], {
        queryParams: { error: 'access_denied' }
      });
    }
    
    return throwError(() => error);
  }

  private handleUnauthorized(): void {
    console.log('🔐 Session invalide, déconnexion...');
    
    // Déconnecter l'utilisateur
    this.authService.logout();
    
    // Rediriger vers la page de login avec le returnUrl
    const currentUrl = this.router.url;
    if (currentUrl !== '/login') {
      this.router.navigate(['/login'], {
        queryParams: { 
          returnUrl: currentUrl,
          error: 'session_expired'
        }
      });
    }
  }
}