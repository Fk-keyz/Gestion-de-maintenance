// solution.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { ApiResponse, Solution, SolutionRequest, PaginatedApiResponse, PageResponse } from '../Model/solution';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class SolutionService {
  private baseUrl = `${environment.apiUrl}/solution`;
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  
  authError$ = this.authErrorSubject.asObservable();
  
  private loadingState = new BehaviorSubject<boolean>(false);
  loadingState$ = this.loadingState.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🔧 SolutionService initialisé avec pagination');
  }

  // ==================== MÉTHODES PRIVÉES ====================

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });

    if (token) {
      if (this.isTokenExpired()) {
        console.warn('🔴 Token expiré détecté');
        this.handleAuthError('Token expiré');
        return headers;
      }
      
      headers = headers.set('Authorization', `Bearer ${token}`);
    } else {
      console.warn('⚠️ Aucun token d\'authentification trouvé');
    }

    return headers;
  }

  private isTokenExpired(): boolean {
    const token = this.tokenService.getToken();
    if (!token) return true;
    
    try {
      return this.tokenService.isTokenExpired() === true;
    } catch {
      return true;
    }
  }

  private handleAuthError(message: string): void {
    console.error('🔴 Erreur d\'authentification:', message);
    this.authErrorSubject.next(true);
    
    const currentUrl = this.router.url;
    if (!currentUrl.includes('/login')) {
      sessionStorage.setItem('redirectUrl', currentUrl);
    }
    
    setTimeout(() => {
      this.router.navigate(['/login'], {
        queryParams: { 
          expired: 'true',
          redirect: currentUrl,
          service: 'solution'
        }
      });
    }, 500);
  }

  private tryRefreshToken(): Observable<boolean> {
    const refreshToken = this.tokenService.getRefreshToken();
    
    if (!refreshToken) {
      return of(false);
    }

    return this.http.post<any>(`${environment.apiUrl}/auth/refresh-token`, {
      refreshToken: refreshToken
    }).pipe(
      tap(response => {
        if (response?.token) {
          this.tokenService.saveToken(response.token);
          if (response.refreshToken) {
            this.tokenService.saveRefreshToken(response.refreshToken);
          }
        }
      }),
      map(response => !!response?.token),
      catchError(() => {
        this.tokenService.clearAll();
        return of(false);
      })
    );
  }

  private authenticatedRequest<T>(
    requestFn: () => Observable<T>,
    retryCount = 1
  ): Observable<T> {
    return requestFn().pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401 && retryCount > 0) {
          return this.tryRefreshToken().pipe(
            switchMap(refreshSuccess => {
              if (refreshSuccess) {
                return requestFn();
              } else {
                this.handleAuthError('Session expirée');
                return throwError(() => error);
              }
            }),
            catchError(() => {
              this.handleAuthError('Impossible de rafraîchir la session');
              return throwError(() => error);
            })
          );
        }
        
        if (error.status === 401) {
          this.handleAuthError('Non authentifié');
        }
        
        return throwError(() => error);
      })
    );
  }

  /**
   * ✅ Extrait le message d'erreur du backend
   */
  private extractErrorMessage(error: HttpErrorResponse): string {
    if (error.error) {
      // Format du backend: { statusCode: 400, message: "...", details: "..." }
      if (error.error.message) {
        return error.error.message;
      }
      if (error.error.description) {
        return error.error.description;
      }
      if (error.error.error) {
        return error.error.error;
      }
      if (typeof error.error === 'string') {
        return error.error;
      }
    }
    
    // Messages par défaut selon le code HTTP
    switch (error.status) {
      case 0:
        return 'Impossible de se connecter au serveur';
      case 400:
        return 'Données invalides';
      case 401:
        return 'Session expirée';
      case 403:
        return 'Accès refusé';
      case 404:
        return 'Solution non trouvée';
      case 409:
        return 'Cette solution existe déjà';
      case 422:
        return 'Données non valides';
      case 500:
        return 'Erreur interne du serveur';
      default:
        return error.message || 'Une erreur est survenue';
    }
  }

  /**
   * ✅ Extrait les détails de l'erreur du backend
   */
  private extractErrorDetails(error: HttpErrorResponse): { message: string; details?: string; statusCode?: number } {
    let message = '';
    let details = '';
    let statusCode = error.status;
    
    if (error.error) {
      message = error.error.message || error.error.description || error.error.error || '';
      details = error.error.details || '';
      statusCode = error.error.statusCode || error.status;
    }
    
    if (!message) {
      message = this.extractErrorMessage(error);
    }
    
    return { message, details, statusCode };
  }

  /**
   * ✅ Gestionnaire d'erreur amélioré
   */
  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API:', error);
    
    // Extraire les informations d'erreur formatées
    const errorInfo = this.extractErrorDetails(error);
    
    console.log('📋 Détails de l\'erreur:', {
      statusCode: errorInfo.statusCode,
      message: errorInfo.message,
      details: errorInfo.details
    });
    
    // Retourner une erreur formatée pour le composant
    return throwError(() => ({
      message: errorInfo.message,
    
      originalError: error
    }));
  }

  // ==================== MÉTHODES PAGINÉES ====================

  getSolutionsPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Solution>> {
    console.log(`📄 Chargement page ${page + 1}, taille: ${size}`);
    
    this.loadingState.next(true);
    
    return this.authenticatedRequest(() => 
      this.http.get<PaginatedApiResponse<Solution>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        params: new HttpParams()
          .set('page', page.toString())
          .set('size', size.toString()),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Solutions paginées récupérées');
        }),
        map(response => response.body as PaginatedApiResponse<Solution>),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      )
    );
  }

  getAllSolutions(): Observable<ApiResponse<Solution[]>> {
    console.log('⚠️ Utilisation de getAllSolutions (non paginé)');
    
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Solution[]>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Solutions récupérées');
        }),
        map(response => response.body as ApiResponse<Solution[]>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  searchSolutionsPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Solution>> {
    console.log(`🔎 Recherche paginée: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    return this.authenticatedRequest(() => {
      let params = new HttpParams()
        .set('page', page.toString())
        .set('size', size.toString());
      
      if (searchTerm.trim()) {
        params = params.set('q', searchTerm.trim());
      }
      
      return this.http.get<PaginatedApiResponse<Solution>>(
        `${this.baseUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: params,
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Recherche paginée réussie');
        }),
        map(response => response.body as PaginatedApiResponse<Solution>),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      );
    });
  }

  // ==================== MÉTHODES CRUD ====================

  getSolutionByPublicId(publicId: string): Observable<ApiResponse<Solution>> {
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Solution>>(`${this.baseUrl}/get/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<Solution>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createSolution(solutionData: SolutionRequest): Observable<ApiResponse<Solution>> {
    const data = { 
      nom: solutionData.nom.trim()
    };

    return this.authenticatedRequest(() => 
      this.http.post<ApiResponse<Solution>>(
        `${this.baseUrl}/save`, 
        data, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Solution>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateSolution(publicId: string, solutionData: SolutionRequest): Observable<ApiResponse<Solution>> {
    const data = {
      nom: solutionData.nom.trim()
    };

    return this.authenticatedRequest(() => 
      this.http.put<ApiResponse<Solution>>(
        `${this.baseUrl}/update/${publicId}`, 
        data, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Solution>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deleteSolution(publicId: string): Observable<ApiResponse<void>> {
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<void>>(`${this.baseUrl}/delete/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  testConnection(): Observable<any> {
    return this.http.get(`${this.baseUrl}/all`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      catchError(this.handleError.bind(this))
    );
  }

  checkApiHealth(): Observable<boolean> {
    return this.http.head(`${this.baseUrl}/all`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => response.status === 200),
      catchError(() => of(false))
    );
  }

  isAuthenticated(): boolean {
    const token = this.tokenService.getToken();
    if (!token) return false;
    
    return !this.isTokenExpired();
  }
}