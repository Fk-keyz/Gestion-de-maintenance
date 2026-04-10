import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { 
  TypePrestation, 
  CategoriePrestation,
  PaginatedApiResponse, 
  ApiResponse, 
  PageRequest 
} from '../Model/type';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class TypeService {
  private baseUrl = `${environment.apiUrl}/typePrestation`;
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<TypePrestation> | null>(null);
  
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🔧 TypeService initialisé');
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
          service: 'type-prestation'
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
        return 'Type de prestation non trouvé';
      case 409:
        return 'Ce type de prestation existe déjà';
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
    console.error('❌ Erreur API TypeService:', error);
    
    const errorInfo = this.extractErrorDetails(error);
    
    console.log('📋 Détails de l\'erreur:', {
      statusCode: errorInfo.statusCode,
      message: errorInfo.message,
      details: errorInfo.details
    });
    
    return throwError(() => ({
      message: errorInfo.message,
      
    }));
  }

  // ==================== MÉTHODES PAGINÉES ====================

  getTypePrestationsPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<TypePrestation>> {
    console.log(`📄 Chargement page ${page + 1} des types, taille: ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/all`, {
      headers: this.getHeaders(),
      params: params,
      observe: 'response'
    }).pipe(
      tap(response => {
        console.log('✅ Réponse API:', response.body);
      }),
      map(response => {
        const apiResponse = response.body as ApiResponse<any>;
        
        if (apiResponse.data && apiResponse.data.content) {
          return {
            code: apiResponse.code,
            description: apiResponse.description,
            data: apiResponse.data
          } as PaginatedApiResponse<TypePrestation>;
        } else if (Array.isArray(apiResponse.data)) {
          const startIndex = page * size;
          const endIndex = startIndex + size;
          const paginatedData = apiResponse.data.slice(startIndex, endIndex);
          
          return {
            code: apiResponse.code,
            description: apiResponse.description,
            data: {
              content: paginatedData,
              totalElements: apiResponse.data.length,
              totalPages: Math.ceil(apiResponse.data.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: endIndex >= apiResponse.data.length,
              numberOfElements: paginatedData.length,
              empty: paginatedData.length === 0
            }
          } as PaginatedApiResponse<TypePrestation>;
        } else {
          console.warn('⚠️ Format de réponse inattendu:', apiResponse);
          return {
            code: apiResponse.code || 500,
            description: apiResponse.description || 'Format de données invalide',
            data: {
              content: [],
              totalElements: 0,
              totalPages: 0,
              size: size,
              number: page,
              first: true,
              last: true,
              numberOfElements: 0,
              empty: true
            }
          } as PaginatedApiResponse<TypePrestation>;
        }
      }),
      tap(response => {
        this.currentDataSubject.next(response);
        this.loadingState.next(false);
      }),
      catchError(this.handleError.bind(this))
    );
  }

  // ==================== MÉTHODES CRUD ====================

  createTypePrestation(data: {
    libelle: string;
    categoriePrestation?: { publicId: string };
    status?: string;
  }): Observable<ApiResponse<TypePrestation>> {
    console.log('📝 Création type prestation:', data);
    
    const typePrestationData = {
      libelle: data.libelle.trim(),
      categoriePrestation: data.categoriePrestation,
      status: data.status || 'DISPONIBLE'
    };

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<TypePrestation>>(
        `${this.baseUrl}/save`, 
        typePrestationData, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Type créé:', response.body);
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<TypePrestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateTypePrestation(publicId: string, typePrestationData: Partial<TypePrestation>): Observable<ApiResponse<TypePrestation>> {
    console.log('✏️ Mise à jour type:', publicId, typePrestationData);
    
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<TypePrestation>>(
        `${this.baseUrl}/update/${publicId}`, 
        typePrestationData, 
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(() => {
          this.refreshCurrentPage();
        }),
        map(response => response.body as ApiResponse<TypePrestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deleteTypePrestation(publicId: string): Observable<ApiResponse<void>> {
    console.log('🗑️ Suppression type:', publicId);
    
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

  getTypePrestationByPublicId(publicId: string): Observable<ApiResponse<TypePrestation>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<TypePrestation>>(`${this.baseUrl}/get/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<TypePrestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getAllTypePrestations(): Observable<ApiResponse<TypePrestation[]>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<TypePrestation[]>>(`${this.baseUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<TypePrestation[]>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES POUR CATÉGORIES ====================

  getCategories(): Observable<ApiResponse<CategoriePrestation[]>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<CategoriePrestation[]>>(`${environment.apiUrl}/categoriePrestation/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<CategoriePrestation[]>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES DE GESTION DE PAGINATION ====================

  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    this.getTypePrestationsPaginated(currentState.page, currentState.size).subscribe();
  }

  getCurrentData(): PaginatedApiResponse<TypePrestation> | null {
    return this.currentDataSubject.value;
  }
}