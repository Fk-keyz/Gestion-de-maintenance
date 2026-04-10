import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { TypeRapport, TypeRapportRequest } from '../Model/type-rapport';
import { PageRequest, PaginatedApiResponse, ApiResponse } from './prestation.service';

@Injectable({
  providedIn: 'root'
})
export class TypeRapportService {
  private apiUrl = `${environment.apiUrl}/typeRapport`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<TypeRapport> | null>(null);
  
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('📋 TypeRapportService initialisé');
  }

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API TypeRapportService:', error);
    
    let errorMessage = 'Une erreur est survenue';
    
    if (error.error?.description) {
      errorMessage = error.error.description;
    } else if (error.error?.message) {
      errorMessage = error.error.message;
    } else if (error.statusText) {
      errorMessage = error.statusText;
    }
    
    switch (error.status) {
      case 0:
        errorMessage = 'Impossible de se connecter au serveur';
        break;
      case 401:
        errorMessage = 'Session expirée';
        this.authErrorSubject.next(true);
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 1000);
        break;
      case 404:
        errorMessage = 'Type de rapport non trouvé';
        break;
      case 409:
        errorMessage = 'Ce type de rapport existe déjà';
        break;
    }
    
    return throwError(() => ({
      message: errorMessage,
      status: error.status
    }));
  }

  getTypesRapportPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<TypeRapport>> {
    console.log(`📄 Chargement types de rapport - page ${page + 1}, taille ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('📄 Réponse types de rapport:', response);
        
        if (response.code === 200 && response.data) {
          const paginatedResponse: PaginatedApiResponse<TypeRapport> = {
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
          
          console.log('✅ Types de rapport paginés:', {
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
      catchError(this.handleError),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  searchTypesRapportPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<TypeRapport>> {
    console.log(`🔎 Recherche types de rapport: "${searchTerm}" - page ${page + 1}`);
    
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
          // Filtrer les résultats localement si l'API ne supporte pas la recherche
          const allContent = response.data.content || [];
          const filteredContent = searchTerm.trim() ? 
            allContent.filter((type: TypeRapport) => 
              type.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              type.status.toLowerCase().includes(searchTerm.toLowerCase())
            ) : allContent;
          
          const paginatedResponse: PaginatedApiResponse<TypeRapport> = {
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
            allContent.filter((type: TypeRapport) => 
              type.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              type.status.toLowerCase().includes(searchTerm.toLowerCase())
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
      catchError(this.handleError),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  getTypeRapportByPublicId(publicId: string): Observable<ApiResponse<TypeRapport>> {
    return this.http.get<ApiResponse<TypeRapport>>(`${this.apiUrl}/get/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError)
    );
  }

  createTypeRapport(typeRapportData: TypeRapportRequest): Observable<ApiResponse<TypeRapport>> {
    return this.http.post<ApiResponse<TypeRapport>>(
      `${this.apiUrl}/save`, 
      typeRapportData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  updateTypeRapport(publicId: string, typeRapportData: TypeRapportRequest): Observable<ApiResponse<TypeRapport>> {
    return this.http.put<ApiResponse<TypeRapport>>(
      `${this.apiUrl}/update/${publicId}`, 
      typeRapportData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  deleteTypeRapport(publicId: string): Observable<ApiResponse<void>> {
    return this.http.get<ApiResponse<void>>(`${this.apiUrl}/delete/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  getAllTypesRapport(): Observable<ApiResponse<TypeRapport[]>> {
    return this.http.get<ApiResponse<TypeRapport[]>>(`${this.apiUrl}/allWithoutPagination`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError)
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
      this.searchTypesRapportPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getTypesRapportPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  goToPage(page: number): Observable<PaginatedApiResponse<TypeRapport>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchTypesRapportPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getTypesRapportPaginated(page, currentState.size);
    }
  }

  changePageSize(size: number): Observable<PaginatedApiResponse<TypeRapport>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchTypesRapportPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getTypesRapportPaginated(0, size);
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
      catchError(error => {
        console.error('🔧 Test connexion échoué:', error);
        return this.handleError(error);
      })
    );
  }

  debugStatus(): void {
    console.group('🔍 Debug TypeRapportService');
    console.log('API URL:', this.apiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Loading:', this.loadingState.value);
    console.groupEnd();
  }

  getCurrentData(): PaginatedApiResponse<TypeRapport> | null {
    return this.currentDataSubject.value;
  }

  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }
}