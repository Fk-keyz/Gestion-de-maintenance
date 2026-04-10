import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { Pays, PaysRequest, PaginatedApiResponse, ApiResponse, PageRequest } from '../Model/pays';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class PaysService {
  private baseUrl = `${environment.apiUrl}/pays`;
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  
  authError$ = this.authErrorSubject.asObservable();
  
  // Sujets pour la pagination
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<Pays> | null>(null);
  
  // Observables publics
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🌍 PaysService initialisé');
    this.debugAuthStatus();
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
          service: 'pays'
        }
      });
    }, 500);
  }

  private tryRefreshToken(): Observable<boolean> {
    const refreshToken = this.tokenService.getRefreshToken();
    
    if (!refreshToken) {
      return of(false);
    }

    return this.http.post<any>( `${environment.apiUrl}/auth/refresh-token`, {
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
        return 'Pays non trouvé';
      case 409:
        return 'Ce pays existe déjà';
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
    console.error('❌ Erreur API Pays:', error);
    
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
    
    }));
  }

  // ==================== MÉTHODES POUR TOUS LES PAYS SANS PAGINATION ====================

  /**
   * Récupérer TOUS les pays sans pagination
   * Utilise une grande taille de page pour tout récupérer
   */
  getAllCountries(): Observable<Pays[]> {
    console.log('🌍 Récupération de TOUS les pays (sans pagination)');
    
    return this.authenticatedRequest(() => {
      const params = new HttpParams()
        .set('page', '0')
        .set('size', '1000');
      
      return this.http.get<ApiResponse<any>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        params: params,
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Réponse getAllCountries:', {
            status: response.status,
            body: response.body
          });
        }),
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            if (response.body.data.content && Array.isArray(response.body.data.content)) {
              console.log(`✅ ${response.body.data.content.length} pays récupérés`);
              return response.body.data.content;
            }
            else if (Array.isArray(response.body.data)) {
              console.log(`✅ ${response.body.data.length} pays récupérés`);
              return response.body.data;
            }
          }
          console.warn('⚠️ Format de réponse inattendu');
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllCountries:', error);
          return this.handleError(error);
        })
      );
    });
  }

  /**
   * Récupérer tous les pays (sans pagination, réponse complète)
   */
  getAll(): Observable<ApiResponse<Pays[]>> {
    console.log('📋 Récupération de tous les pays (getAll)');
    
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Pays[]>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Tous les pays récupérés:', {
            count: response.body?.data?.length || 0
          });
        }),
        map(response => response.body as ApiResponse<Pays[]>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  /**
   * Récupérer tous les pays (version simplifiée - seulement le tableau)
   */
  getAllSimple(): Observable<Pays[]> {
    console.log('📋 Récupération simplifiée des pays');
    
    return this.http.get<ApiResponse<Pays[]>>(`${this.baseUrl}/all`, {
      headers: this.getHeaders()
    }).pipe(
      tap(response => {
        console.log('✅ Pays récupérés (simple):', {
          count: response?.data?.length || 0
        });
      }),
      map(response => response?.data || []),
      catchError((error) => {
        console.error('❌ Erreur getAllSimple:', error);
        return of([]);
      })
    );
  }

  /**
   * Version optimisée pour le formulaire Filiale
   */
  getCountriesForSelect(): Observable<string[]> {
    console.log('📋 Récupération pays pour select');
    
    return this.getAllCountries().pipe(
      map(pays => {
        const countries = pays
          .map(p => p.libelle)
          .filter((libelle): libelle is string => 
            libelle !== undefined && libelle !== null && libelle.trim() !== ''
          )
          .sort((a, b) => a.localeCompare(b));
        
        console.log(`✅ ${countries.length} pays disponibles pour select`);
        return countries;
      }),
      catchError((error) => {
        console.error('❌ Erreur getCountriesForSelect:', error);
        return of(['France', 'Maroc', 'Algérie', 'Tunisie', 'Sénégal', 'Côte d\'Ivoire', 'Cameroun']);
      })
    );
  }

  // ==================== MÉTHODES PAGINÉES ====================

  /**
   * Récupérer les pays avec pagination
   */
  getPaysPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Pays>> {
    console.log(`📄 Chargement page ${page + 1} des pays, taille: ${size}`);
    
    this.loadingState.next(true);
    
    return this.authenticatedRequest(() => 
      this.http.get<PaginatedApiResponse<Pays>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        params: new HttpParams()
          .set('page', page.toString())
          .set('size', size.toString()),
        observe: 'response'
      }).pipe(
        tap(response => {
          if (response.body?.data) {
            console.log('✅ Pays paginés récupérés:', {
              total: response.body.data.totalElements,
              page: response.body.data.number + 1,
              pages: response.body.data.totalPages
            });
            
            this.currentDataSubject.next(response.body);
          }
        }),
        map(response => response.body as PaginatedApiResponse<Pays>),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      )
    );
  }

  /**
   * Rechercher des pays avec pagination
   */
  searchPaysPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Pays>> {
    console.log(`🔎 Recherche paginée de pays: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    return this.authenticatedRequest(() => {
      let params = new HttpParams()
        .set('page', page.toString())
        .set('size', size.toString());
      
      if (searchTerm.trim()) {
        params = params.set('q', searchTerm.trim());
      }
      
      return this.http.get<PaginatedApiResponse<Pays>>(
        `${this.baseUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: params,
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          if (response.body?.data) {
            console.log('✅ Recherche paginée réussie:', {
              found: response.body.data.content?.length || 0,
              total: response.body.data.totalElements
            });
            
            this.currentDataSubject.next(response.body);
          }
        }),
        map(response => response.body as PaginatedApiResponse<Pays>),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      );
    });
  }

  /**
   * Récupérer tous les pays (sans pagination) - Ancienne version pour compatibilité
   */
  getAllPays(): Observable<ApiResponse<Pays[]>> {
    console.log('⚠️ Utilisation de getAllPays (non paginé)');
    
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Pays[]>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<Pays[]>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES CRUD ====================

  getPaysByPublicId(publicId: string): Observable<ApiResponse<Pays>> {
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Pays>>(`${this.baseUrl}/get/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<Pays>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createPays(libelle: string): Observable<ApiResponse<Pays>> {
    const paysData = { 
      libelle: libelle.trim()
    };

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Pays>>(
        `${this.baseUrl}/save`, 
        paysData, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(() => {
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<Pays>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createPaysComplete(pays: Partial<Pays>): Observable<ApiResponse<Pays>> {
    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Pays>>(
        `${this.baseUrl}/save`, 
        pays, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(() => {
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<Pays>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updatePays(publicId: string, paysData: Partial<Pays>): Observable<ApiResponse<Pays>> {
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Pays>>(
        `${this.baseUrl}/update/${publicId}`, 
        paysData, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(() => {
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<Pays>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deletePays(publicId: string): Observable<ApiResponse<void>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<void>>(`${this.baseUrl}/delete/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(() => {
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  /**
   * Rechercher des pays (version non paginée - pour compatibilité)
   */
  searchPays(searchTerm: string): Observable<ApiResponse<Pays[]>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Pays[]>>(
        `${this.baseUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: new HttpParams().set('q', searchTerm)
        }
      ).pipe(
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES DE GESTION DE PAGINATION ====================

  /**
   * Mettre à jour l'état de pagination
   */
  updatePaginationState(state: Partial<PageRequest>): void {
    const currentState = this.paginationState.value;
    this.paginationState.next({
      ...currentState,
      ...state
    });
  }

  /**
   * Récupérer l'état de pagination courant
   */
  getCurrentPaginationState(): PageRequest {
    return this.paginationState.value;
  }

  /**
   * Rafraîchir la page courante
   */
  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      this.searchPaysPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getPaysPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  /**
   * Changer de page
   */
  goToPage(page: number): Observable<PaginatedApiResponse<Pays>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchPaysPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getPaysPaginated(page, currentState.size);
    }
  }

  /**
   * Changer la taille de la page
   */
  changePageSize(size: number): Observable<PaginatedApiResponse<Pays>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchPaysPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getPaysPaginated(0, size);
    }
  }

  /**
   * Réinitialiser la pagination
   */
  resetPagination(): void {
    this.paginationState.next({
      page: 0,
      size: 10,
      sort: 'id',
      direction: 'desc'
    });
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

  debugAuthStatus(): void {
    console.group('🔍 Debug Authentification PaysService');
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Token expiré:', this.isTokenExpired());
    console.log('Refresh Token présent:', !!this.tokenService.getRefreshToken());
    console.groupEnd();
  }

  logout(): void {
    this.tokenService.clearAll();
    this.authErrorSubject.next(false);
    this.router.navigate(['/login']);
  }

  /**
   * Obtenir les données courantes
   */
  getCurrentData(): PaginatedApiResponse<Pays> | null {
    return this.currentDataSubject.value;
  }

  /**
   * Vérifier si des données sont chargées
   */
  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }
}