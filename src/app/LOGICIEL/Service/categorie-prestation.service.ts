import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { CategoriePrestation, CategoriePrestationRequest } from '../Model/categorie-prestation';
import { PageRequest, PaginatedApiResponse, ApiResponse } from './prestation.service';

@Injectable({
  providedIn: 'root'
})
export class CategoriePrestationService {
  private apiUrl = `${environment.apiUrl}/categoriePrestation`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<CategoriePrestation> | null>(null);
  
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🏷️ CategoriePrestationService initialisé');
  }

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
          service: 'categorie-prestation'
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
        return 'Catégorie non trouvée';
      case 409:
        return 'Cette catégorie existe déjà';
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
    console.error('❌ Erreur API CategoriePrestationService:', error);
    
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

  // ==================== MÉTHODES PAGINÉES ====================

  getCategoriesPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<CategoriePrestation>> {
    console.log(`📄 Chargement catégories - page ${page + 1}, taille ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('📄 Réponse catégories:', response);
        
        if (response.code === 200 && response.data) {
          const paginatedResponse: PaginatedApiResponse<CategoriePrestation> = {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              empty: response.data.empty || false
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
          
          console.log('✅ Catégories paginées:', {
            total: paginatedResponse.data.totalElements,
            page: paginatedResponse.data.number + 1,
            pages: paginatedResponse.data.totalPages,
            content: paginatedResponse.data.content.length
          });
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          return {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              empty: response.data.empty || false
            },
            description: response.description || 'Succès'
          };
        }
        throw new Error('Format de réponse invalide');
      }),
      catchError(this.handleError.bind(this)),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  searchCategoriesPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<CategoriePrestation>> {
    console.log(`🔎 Recherche catégories: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    if (searchTerm.trim()) {
      params = params.set('q', searchTerm.trim());
    }
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        if (response.code === 200 && response.data) {
          const allContent = response.data.content || [];
          const filteredContent = searchTerm.trim() ? 
            allContent.filter((cat: CategoriePrestation) => 
              cat.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              cat.status.toLowerCase().includes(searchTerm.toLowerCase())
            ) : allContent;
          
          const paginatedResponse: PaginatedApiResponse<CategoriePrestation> = {
            code: 200,
            data: {
              content: filteredContent,
              totalElements: filteredContent.length,
              totalPages: Math.ceil(filteredContent.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= filteredContent.length,
              empty: filteredContent.length === 0
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          const allContent = response.data.content || [];
          const filteredContent = searchTerm.trim() ? 
            allContent.filter((cat: CategoriePrestation) => 
              cat.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              cat.status.toLowerCase().includes(searchTerm.toLowerCase())
            ) : allContent;
          
          return {
            code: 200,
            data: {
              content: filteredContent.slice(page * size, (page + 1) * size),
              totalElements: filteredContent.length,
              totalPages: Math.ceil(filteredContent.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= filteredContent.length,
              empty: filteredContent.length === 0
            },
            description: response.description || 'Succès'
          };
        }
        throw new Error('Format de réponse invalide');
      }),
      catchError(this.handleError.bind(this)),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  getCategoryByPublicId(publicId: string): Observable<ApiResponse<CategoriePrestation>> {
    return this.http.get<ApiResponse<CategoriePrestation>>(`${this.apiUrl}/get/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError.bind(this))
    );
  }

  createCategory(categoryData: CategoriePrestationRequest): Observable<ApiResponse<CategoriePrestation>> {
    return this.http.post<ApiResponse<CategoriePrestation>>(
      `${this.apiUrl}/save`, 
      categoryData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  updateCategory(publicId: string, categoryData: CategoriePrestationRequest): Observable<ApiResponse<CategoriePrestation>> {
    return this.http.put<ApiResponse<CategoriePrestation>>(
      `${this.apiUrl}/update/${publicId}`, 
      categoryData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  deleteCategory(publicId: string): Observable<ApiResponse<void>> {
    return this.http.get<ApiResponse<void>>(`${this.apiUrl}/delete/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  getAllCategories(): Observable<ApiResponse<CategoriePrestation[]>> {
    return this.http.get<ApiResponse<CategoriePrestation[]>>(`${this.apiUrl}/allWithoutPagination`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError.bind(this))
    );
  }

  updatePaginationState(state: Partial<PageRequest>): void {
    const currentState = this.paginationState.value;
    this.paginationState.next({
      ...currentState,
      ...state
    });
  }

  getCurrentPaginationState(): PageRequest {
    return this.paginationState.value;
  }

  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      this.searchCategoriesPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getCategoriesPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  goToPage(page: number): Observable<PaginatedApiResponse<CategoriePrestation>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchCategoriesPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getCategoriesPaginated(page, currentState.size);
    }
  }

  changePageSize(size: number): Observable<PaginatedApiResponse<CategoriePrestation>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchCategoriesPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getCategoriesPaginated(0, size);
    }
  }

  resetPagination(): void {
    this.paginationState.next({
      page: 0,
      size: 10,
      sort: 'id',
      direction: 'desc'
    });
  }

  testConnection(): Observable<any> {
    return this.http.get(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: new HttpParams().set('page', '0').set('size', '1')
    }).pipe(
      tap(response => console.log('🔧 Test connexion réussi:', response)),
      catchError(this.handleError.bind(this))
    );
  }

  debugStatus(): void {
    console.group('🔍 Debug CategoriePrestationService');
    console.log('API URL:', this.apiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Loading:', this.loadingState.value);
    console.groupEnd();
  }

  getCurrentData(): PaginatedApiResponse<CategoriePrestation> | null {
    return this.currentDataSubject.value;
  }

  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }
}