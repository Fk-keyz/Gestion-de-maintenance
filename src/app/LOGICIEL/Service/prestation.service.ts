import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of, forkJoin } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { Prestation, PrestationMultipleRequest, PrestationPanierItem, Rapport, RapportAPI, RapportDisplay, RapportRequest } from '../Model/prestation';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { TypePrestation } from '../Model/type';
import { AuthService } from '../PAGES/Auth/auth.service';

// Interfaces
export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

interface BaseResponsePage<T> {
  code: number;
  description: string;
  data: PageData<T>;
}

interface PageData<T> {
  size: number | undefined;
  totalElements: number;
  totalPages: number;
  pageable?: {
    size: number;
  };
  content: T[];
  number: number;
  sort?: {
    sorted?: boolean;
    unsorted?: boolean;
    empty?: boolean;
  };
  first: boolean;
  last: boolean;
  numberOfElements?: number;
  empty: boolean;
}

export interface ApiResponse<T> {
  code: number;
  description: string;
  data: T;
}

export interface PaginatedApiResponse<T> {
  code: number;
  description: string;
  data: Page<T>;
}

export interface PageRequest {
  page: number;
  size: number;
  sort?: string;
  direction?: 'asc' | 'desc';
  searchTerm?: string;
}

export interface PrestationRequest {
  libelle: string;
  nom?: string;
  prenom?: string;
  dateDebut: string | Date;
  dateFin?: string | Date;
  solutionId: string;
  typePrestationId: string;
  agenceId: string;
}

export interface Observation {
  id?: number;
  publicId?: string;
  libelle: string;
  date: string | Date;
  prestation?: {
    publicId: string;
    libelle?: string;
  };
  createdAt?: Date;
  updatedAt?: Date;
  description?: string;
}

export interface SavePrestationSolutionAgenceUpdateRequest {
  prestations: Array<{
    solutionPublicId: string;
    agencePublicId: string;
    dateDebut: string;
    dateFin: string | null;
    dateDebutEffective?: string | null;
    dateFinEffective?: string | null;
  }>;
  libelle: string;
  nom: string;
  typePrestation: {
    publicId: string;
  };
  statut: string;
  versionSolution: string;
  priorite: string;
  planificateurs: string;
  force: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class PrestationService {
  private baseUrl = `${environment.apiUrl}/prestation`;
  private observationBaseUrl = `${environment.apiUrl}/observation`;
  private rapportBaseUrl = `${environment.apiUrl}/rapport`;

  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();

  private panierSubject = new BehaviorSubject<PrestationPanierItem[]>([]);
  panier$ = this.panierSubject.asObservable();

  private loadingState = new BehaviorSubject<boolean>(false);
  loadingState$ = this.loadingState.asObservable();

  private selectedPrestationSubject = new BehaviorSubject<Prestation | null>(null);
  selectedPrestation$ = this.selectedPrestationSubject.asObservable();

  private observationPanelStateSubject = new BehaviorSubject<boolean>(false);
  observationPanelState$ = this.observationPanelStateSubject.asObservable();
  convertArrayToPaginatedResponse: any;
  getPrestationsPaginatedSimple: any;

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService,
    private authService: AuthService
  ) {
    console.log('💼 PrestationService initialisé avec panier');
  }

  // ==================== GESTION DU PANIER ====================
  ajouterAuPanier(item: PrestationPanierItem): void {
    const currentPanier = this.panierSubject.value;
    const exists = currentPanier.some(existing =>
      existing.agence.publicId === item.agence.publicId &&
      existing.solution.publicId === item.solution.publicId &&
      new Date(existing.dateDebut).toISOString() === new Date(item.dateDebut).toISOString()
    );

    if (!exists) {
      const newPanier = [...currentPanier, item];
      this.panierSubject.next(newPanier);
      console.log('✅ Item ajouté au panier:', item);
    } else {
      console.log('⚠️ Item déjà dans le panier');
    }
  }

  retirerDuPanier(index: number): void {
    const currentPanier = this.panierSubject.value;
    if (index >= 0 && index < currentPanier.length) {
      const newPanier = currentPanier.filter((_, i) => i !== index);
      this.panierSubject.next(newPanier);
      console.log('🗑️ Item retiré du panier à l\'index:', index);
    }
  }

  viderPanier(): void {
    this.panierSubject.next([]);
    console.log('🧹 Panier vidé');
  }

  getPanier(): PrestationPanierItem[] {
    return this.panierSubject.value;
  }

  // ==================== MÉTHODES PRIVÉES D'AUTHENTIFICATION ====================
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
          service: 'prestation'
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

  // ==================== GESTION DES ERREURS AMÉLIORÉE ====================
  
  /**
   * Extrait le message d'erreur du backend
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
        return 'Ressource non trouvée';
      case 409:
        return 'Cette ressource existe déjà';
      case 422:
        return 'Données non valides';
      case 500:
        return 'Erreur interne du serveur';
      default:
        return error.message || 'Une erreur est survenue';
    }
  }

  /**
   * Extrait les détails de l'erreur du backend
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
   * Gestionnaire d'erreur amélioré
   */
  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API PrestationService:', error);
    
    const errorInfo = this.extractErrorDetails(error);
    
    console.log('📋 Détails de l\'erreur:', {
      statusCode: errorInfo.statusCode,
      message: errorInfo.message,
      details: errorInfo.details
    });
    
    return throwError(() => ({
      message: errorInfo.message,
      details: errorInfo.details,
      status: errorInfo.statusCode,
      originalError: error
    }));
  }

  private getCurrentUserName(): string {
    const usernameFromToken = this.tokenService.getUsernameFromToken();
    if (usernameFromToken) {
      return usernameFromToken;
    }

    const userData = this.tokenService.getUser();
    if (userData?.nom) {
      return userData.nom;
    }

    const decodedToken = this.tokenService.decodeToken();
    if (decodedToken?.nom) {
      return decodedToken.nom;
    }

    return 'Utilisateur';
  }

  private formatDateForApi(date: string | Date): string {
    if (!date) return new Date().toISOString();

    let dateObj: Date;

    if (typeof date === 'string') {
      if (date.includes('T')) {
        dateObj = new Date(date);
      } else {
        dateObj = new Date(date + 'T00:00:00');
      }
    } else {
      dateObj = date;
    }

    return dateObj.toISOString();
  }

  // ==================== CRUD PRESTATION ====================
  
  createPrestation(prestationData: any): Observable<ApiResponse<Prestation>> {
    const userName = this.getCurrentUserName();
    const currentUser = this.authService.getCurrentUser();

    const preparedData = {
      libelle: prestationData.libelle,
      nom: userName,
      prenom: '',
      dateDebut: prestationData.dateDebut,
      dateFin: prestationData.dateFin || null,
      dateDebutEffective: prestationData.dateDebutEffective || null,
      dateFinEffective: prestationData.dateFinEffective || null,
      typePrestation: {
        publicId: prestationData.typePrestationId
      },
      solution: {
        publicId: prestationData.solutionId
      },
      agence: {
        publicId: prestationData.agenceId
      },
      clientNom: prestationData.clientNom || '',
      versionSolution: prestationData.versionSolution || '',
      priorite: prestationData.priorite || 'NON_URGENT',
      planificateurs: prestationData.planificateurs || '',
      realisateurs: prestationData.realisateurs || '',
      userId: currentUser?.id || null,
      valide: false,
      cloture: false,
      dateCloture: null
    };

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Prestation>>(
        `${this.baseUrl}/save`,
        preparedData,
        { headers: this.getHeaders() }
      ).pipe(
        map(response => response),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getPrestation(publicId: string): Observable<ApiResponse<Prestation>> {
    console.log('🔍 Récupération de la prestation:', publicId);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Prestation>>(
        `${this.baseUrl}/get/${publicId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updatePrestation(publicId: string, prestation: Partial<Prestation>): Observable<ApiResponse<Prestation>> {
    const userName = this.getCurrentUserName();

    console.log('✏️ Mise à jour de la prestation:', publicId, prestation);

    const preparedData = {
      ...prestation,
      lastModifiedBy: userName
    };

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/update/${publicId}`,
        preparedData,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Réponse mise à jour:', response.body);
        }),
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deletePrestation(publicId: string): Observable<ApiResponse<any>> {
    console.log('🗑️ Suppression de la prestation (GET):', publicId);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(`${this.baseUrl}/delete/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => response.body as ApiResponse<any>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  cloturerPrestation(publicId: string): Observable<ApiResponse<Prestation>> {
    console.log('✅ Clôture de la prestation:', publicId);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/cloturePrestation/${publicId}`,
        {},
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  marquerNonRealise(publicId: string): Observable<ApiResponse<Prestation>> {
    console.log('❌ Marquer comme non réalisé:', publicId);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/nonRealisationPrestation/${publicId}`,
        {},
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  validatePrestation(publicId: string): Observable<ApiResponse<Prestation>> {
    console.log('✅ Validation de la prestation:', publicId);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/validatePrestation/${publicId}`,
        {},
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createPrestationsMultipleWithCheck(request: PrestationMultipleRequest, force: boolean = false): Observable<ApiResponse<Prestation[]>> {
    const userName = this.getCurrentUserName();
    const currentUser = this.authService.getCurrentUser();

    const url = `${this.baseUrl}/savePrestationSolutionAgenceUpdate`;
    
    const body: SavePrestationSolutionAgenceUpdateRequest = {
      prestations: request.items.map(item => ({
        solutionPublicId: item.solutionId,
        agencePublicId: item.agenceId,
        dateDebut: this.formatDateForApi(item.dateDebut),
        dateFin: item.dateFin ? this.formatDateForApi(item.dateFin) : null,
        dateDebutEffective: item.dateDebutEffective ? this.formatDateForApi(item.dateDebutEffective) : null,
        dateFinEffective: item.dateFinEffective ? this.formatDateForApi(item.dateFinEffective) : null
      })),
      libelle: request.libelle.trim(),
      nom: userName,
      typePrestation: { 
        publicId: request.typePrestationId 
      },
      statut: 'EN_ATTENTE',
      versionSolution: request.versionSolution || '',
      priorite: request.priorite || 'NON_URGENT',
      planificateurs: request.planificateurs || '',
      force: force
    };

    console.log('📤 Envoi requête avec vérification:', JSON.stringify(body, null, 2));

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Prestation[]>>(
        url,
        body,
        { headers: this.getHeaders() }
      ).pipe(
        map(response => {
          console.log('✅ Réception réponse:', response);
          return response;
        }),
        catchError((error) => {
          console.log('❌ Erreur capturée dans le service:', error);
          
          if (error.error) {
            console.log('❌ Error body (full):', JSON.stringify(error.error, null, 2));
            
            if (typeof error.error === 'string') {
              try {
                const parsed = JSON.parse(error.error);
                console.log('❌ Parsed error (full):', JSON.stringify(parsed, null, 2));
              } catch (e) {
                console.log('❌ Raw error string:', error.error);
              }
            }
          }
          
          return throwError(() => ({
            status: error.status,
            error: error.error,
            message: error.message
          }));
        })
      )
    );
  }

  createPrestationsMultiple(request: PrestationMultipleRequest): Observable<ApiResponse<Prestation[]>> {
    const userName = this.getCurrentUserName();
    const currentUser = this.authService.getCurrentUser();

    const requests = request.items.map(item => {
      const prestationData: any = {
        libelle: request.libelle.trim(),
        nom: userName,
        prenom: '',
        dateDebut: this.formatDateForApi(item.dateDebut),
        dateFin: item.dateFin ? this.formatDateForApi(item.dateFin) : null,
        dateDebutEffective: item.dateDebutEffective ? this.formatDateForApi(item.dateDebutEffective) : null,
        dateFinEffective: item.dateFinEffective ? this.formatDateForApi(item.dateFinEffective) : null,
        typePrestation: { 
          publicId: request.typePrestationId 
        },
        solution: { 
          publicId: item.solutionId 
        },
        agence: { 
          publicId: item.agenceId 
        },
        statut: 'EN_ATTENTE',
        valide: false,
        cloture: false,
        dateCloture: null,
        clientNom: request.clientNom || '',
        versionSolution: request.versionSolution || '',
        priorite: request.priorite || 'NON_URGENT',
        planificateurs: request.planificateurs || '',
        realisateurs: request.realisateurs || '',
        userId: request.userId || currentUser?.id || null
      };

      return this.authenticatedRequest(() =>
        this.http.post<ApiResponse<Prestation>>(
          `${this.baseUrl}/save`,
          prestationData,
          { headers: this.getHeaders() }
        ).pipe(
          map(response => response),
          catchError(this.handleError.bind(this))
        )
      );
    });

    return forkJoin(requests).pipe(
      map(responses => ({
        code: 200,
        description: `${responses.length} prestation(s) créée(s) avec succès`,
        data: responses.map(r => r.data)
      })),
      catchError((error) => {
        console.error('❌ Erreur création multiple:', error);
        return this.handleError(error);
      })
    );
  }

  updatePrestationV2(publicId: string, prestationData: any): Observable<ApiResponse<Prestation>> {
    const userName = this.getCurrentUserName();
    const currentUser = this.authService.getCurrentUser();
    const userId = currentUser?.id || null;

    console.log('✏️ Mise à jour de la prestation (V2):', publicId, prestationData);

    const preparedData = {
      libelle: prestationData.libelle?.trim() || '',
      nom: userName,
      prenom: prestationData.prenom?.trim() || '',
      dateDebut: this.formatDateForApi(prestationData.dateDebut),
      dateFin: prestationData.dateFin ? this.formatDateForApi(prestationData.dateFin) : null,
      statut: prestationData.statut || 'EN_ATTENTE',
      solution: { publicId: prestationData.solutionId },
      typePrestation: {
        publicId: prestationData.typePrestationId,
        libelle: prestationData.typePrestationLibelle || ''
      },
      agence: { publicId: prestationData.agenceId },
      versionSolution: prestationData.versionSolution || '',
      planificateurs: prestationData.planificateurs || '',
      realisateurs: prestationData.realisateurs || '',
      priorite: prestationData.priorite || 'NON_URGENT',
      clientNom: prestationData.clientNom || '',
      userId: userId,
      cloture: prestationData.cloture || false,
      valide: prestationData.valide || false,
      dateCloture: prestationData.dateCloture ? this.formatDateForApi(prestationData.dateCloture) : null
    };

    console.log('📤 Données formatées pour mise à jour:', preparedData);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/update/${publicId}`,
        preparedData,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Réponse mise à jour (V2):', response.body);
        }),
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  prolongerPrestation(publicId: string, dateProlonger: string): Observable<ApiResponse<Prestation>> {
    console.log('📅 Prolongation de la prestation:', publicId, 'jusqu\'au:', dateProlonger);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/prolongerPrestation/${publicId}`,
        { dateProlonger: dateProlonger },
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  demarrerPrestation(publicId: string): Observable<ApiResponse<Prestation>> {
    console.log('▶️ Démarrage de la prestation:', publicId);

    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Prestation>>(
        `${this.baseUrl}/demarrerPrestation/${publicId}`,
        {},
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Prestation>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  annulerPrestation(publicId: string, data: { observation: string }): Observable<ApiResponse<Prestation>> {
    return this.http.put<ApiResponse<Prestation>>(
      `${this.baseUrl}/annulerPrestation/${publicId}`,
      data,
      { headers: this.getHeaders() }
    ).pipe(
      catchError(this.handleError.bind(this))
    );
  }

  // ==================== MÉTHODES POUR LE FILTRAGE PAR RÔLE ====================
  
  getAllPrestationsPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Prestation>> {
    if (this.authService.isCE()) {
      return this.getPrestationsByCE(page, size);
    }
    return this.getPrestationsPaginated(page, size);
  }

  public getPrestationsByCE(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Prestation>> {
    console.log(`🎯 Chargement prestations CE via /pageableTest - page ${page}, size ${size}`);

    const currentUser = this.authService.getCurrentUser();

    if (!currentUser || !currentUser.publicId) {
      console.error('❌ Utilisateur CE non trouvé ou sans publicId');
      return of(this.createEmptyResponse(page, size));
    }

    console.log(`👤 CE publicId: ${currentUser.publicId}`);

    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString())
      .set('sort', 'id,asc');

    console.log(`📡 Appel: ${this.baseUrl}/pageableTest?${params.toString()}`);

    return this.http.get<any>(
      `${this.baseUrl}/pageableTest`,
      {
        headers: this.getHeaders(),
        params: params
      }
    ).pipe(
      tap(response => {
        console.log('📦 Réponse brute /pageableTest:', response);
        console.log('🔍 Structure de la réponse:', {
          hasContent: !!response.content,
          contentLength: response.content?.length,
          hasDataProperty: !!response.data,
          totalElements: response.totalElements,
          keys: Object.keys(response)
        });
      }),
      map(response => {
        if (response.content !== undefined) {
          console.log('✅ Format Spring Page détecté');

          const allPrestations = response.content || [];
          const cePrestations = this.filterForCE(allPrestations, currentUser.publicId);

          return {
            code: 200,
            description: `Prestations récupérées (${cePrestations.length} pour CE)`,
            data: {
              content: cePrestations,
              totalElements: cePrestations.length,
              totalPages: Math.ceil(cePrestations.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= cePrestations.length,
              empty: cePrestations.length === 0
            }
          };
        }

        if (response.data && response.data.content) {
          console.log('✅ Format wrapper data détecté');
          const cePrestations = this.filterForCE(response.data.content, currentUser.publicId);

          return {
            code: response.code || 200,
            description: response.description || 'Prestations récupérées',
            data: {
              content: cePrestations,
              totalElements: cePrestations.length,
              totalPages: Math.ceil(cePrestations.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= cePrestations.length,
              empty: cePrestations.length === 0
            }
          };
        }

        console.warn('⚠️ Format de réponse inconnu');
        return this.createEmptyResponse(page, size);
      }),
      catchError((error) => {
        console.error('❌ Erreur API /pageableTest:', error);
        return of(this.createEmptyResponse(page, size));
      })
    );
  }

  private filterForCE(prestations: Prestation[], cePublicId: string): Prestation[] {
    if (!prestations || prestations.length === 0) {
      return [];
    }

    console.log(`🔍 Filtrage de ${prestations.length} prestations pour CE: ${cePublicId}`);

    const filtered = prestations.filter(prestation => {
      if (!prestation.agence?.client) return false;

      const client = prestation.agence.client;
      const userIntervenants = client.userIntervenants;

      if (userIntervenants && typeof userIntervenants === 'string') {
        const intervenantsList = userIntervenants.split(',').map(id => id.trim());
        const hasAccess = intervenantsList.includes(cePublicId);

        if (hasAccess) {
          console.log(`✅ CE ${cePublicId} a accès à la prestation ${prestation.libelle}`);
          return true;
        }
      }

      return false;
    });

    console.log(`📊 ${filtered.length} prestations après filtrage`);

    if (filtered.length === 0) {
      console.warn('⚠️ Aucune prestation filtrée. Retour de toutes pour debug.');
      return prestations;
    }

    return filtered;
  }

  private convertPageResponse(
    response: BaseResponsePage<Prestation>,
    page: number,
    size: number
  ): PaginatedApiResponse<Prestation> {
    return {
      code: response.code,
      description: response.description,
      data: {
        content: response.data.content || [],
        totalElements: response.data.totalElements || 0,
        totalPages: response.data.totalPages || 0,
        size: response.data.size || response.data.pageable?.size || size,
        number: response.data.number || page,
        first: response.data.first !== undefined ? response.data.first : page === 0,
        last: response.data.last !== undefined ? response.data.last : false,
        empty: response.data.empty !== undefined ? response.data.empty : true
      }
    };
  }

  private getAllPrestationsFallback(page: number, size: number): Observable<PaginatedApiResponse<Prestation>> {
    return this.getPrestationsPaginated(page, size).pipe(
      map(response => {
        if (response.code === 200 && response.data?.content) {
          console.log(`🔄 Fallback: ${response.data.content.length} prestations récupérées via méthode standard`);
          return response;
        }
        return this.createEmptyResponse(page, size);
      }),
      catchError((fallbackError) => {
        console.error('❌ Erreur méthode fallback:', fallbackError);
        return of(this.createEmptyResponse(page, size));
      })
    );
  }

  private createEmptyResponse(page: number, size: number): PaginatedApiResponse<Prestation> {
    return {
      code: 200,
      description: 'Aucune donnée disponible',
      data: {
        content: [],
        totalElements: 0,
        totalPages: 0,
        size: size,
        number: page,
        first: true,
        last: true,
        empty: true
      }
    };
  }

  // ==================== MÉTHODES CLIENTS ET SOLUTIONS ====================
  
  getPrestationsByClient(clientPublicId: string): Observable<Prestation[]> {
    console.log(`🔍 Récupération prestations pour client: ${clientPublicId}`);
    console.log(`🌐 URL appelée: ${this.baseUrl}/allPrestationByClient/${clientPublicId}`);

    const params = new HttpParams().set('status', 'all');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(
        `${this.baseUrl}/allPrestationByClient/${clientPublicId}`,
        {
          headers: this.getHeaders(),
          params: params,
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('📊 STATUS HTTP:', response.status);
          console.log('📦 CORPS BRUT:', response.body);
          console.log('📋 HEADERS:', response.headers);
        }),
        map(response => {
          console.log('🎯 Début traitement réponse...');
          console.log('📄 Réponse complète:', JSON.stringify(response.body, null, 2));

          if (!response.body) {
            console.warn('⚠️ Response body est null/undefined');
            return [];
          }

          console.log('✅ Code réponse:', response.body.code);
          console.log('✅ Description:', response.body.description);
          console.log('✅ Data existe?:', !!response.body.data);

          if (response.body?.code === 200 && response.body?.data) {
            const responseData = response.body.data;
            console.log('📊 Type de data:', typeof responseData);
            console.log('📊 Data keys:', Object.keys(responseData));
            console.log('📊 Content existe?:', 'content' in responseData);
            console.log('📊 Content valeur:', responseData.content);

            if ('content' in responseData && Array.isArray(responseData.content)) {
              const prestations = responseData.content;
              console.log(`✅ ${prestations.length} prestation(s) trouvée(s)`);
              console.log('📋 Prestations:', prestations);
              return prestations;
            }

            console.warn('⚠️ Format data inattendu:', responseData);
          } else if (response.body?.code !== 200) {
            console.warn('⚠️ Code HTTP différent de 200:', response.body?.code);
          }

          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur HTTP:', error);
          console.error('❌ Status:', error.status);
          console.error('❌ Message:', error.message);
          console.error('❌ Error body:', error.error);
          return of([]);
        })
      )
    );
  }

  getSolutionsByClient(clientId: string): Observable<any[]> {
    console.log(`🔧 Récupération des solutions pour le client: ${clientId}`);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any[]>>(
        `${environment.apiUrl}/solution/client/${clientId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            const solutions = Array.isArray(response.body.data)
              ? response.body.data
              : [];
            console.log(`✅ ${solutions.length} solution(s) récupérée(s) pour le client ${clientId}`);
            return solutions;
          }
          return [];
        }),
        catchError((error) => {
          console.error(`❌ Erreur récupération solutions pour client ${clientId}:`, error);
          return of([]);
        })
      )
    );
  }

  getAllClientSolutions(): Observable<any[]> {
    console.log('🔗 Récupération de toutes les associations Client-Solution');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any[]>>(
        `${environment.apiUrl}/clientSolution/allWithoutPagination`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            const data = response.body.data;
            if (Array.isArray(data)) {
              console.log(`✅ ${data.length} associations Client-Solution trouvées`);
              return data;
            }
          }
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllClientSolutions:', error);
          return of([]);
        })
      )
    );
  }

  getSolutionsByClientId(clientId: string): Observable<any[]> {
    console.log(`🔧 Récupération des solutions pour le client: ${clientId}`);

    return this.getAllClientSolutions().pipe(
      map(clientSolutions => {
        const clientSolutionsFiltered = clientSolutions.filter(cs =>
          cs.client?.publicId === clientId ||
          cs.client?.id?.toString() === clientId ||
          cs.clientPublicId === clientId
        );

        const solutions = clientSolutionsFiltered
          .map(cs => cs.solution)
          .filter(solution => solution != null);

        console.log(`✅ ${solutions.length} solutions trouvées pour le client ${clientId} via ClientSolution`);
        return solutions;
      }),
      catchError((error) => {
        console.error(`❌ Erreur getSolutionsByClientId:`, error);
        return of([]);
      })
    );
  }

  getAllClients(): Observable<any[]> {
    console.log('👥 Récupération des clients');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any[] | Page<any>>>(
        `${environment.apiUrl}/client/all`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            let clients: any[] = [];
            const responseData = response.body.data;

            if (Array.isArray(responseData)) {
              clients = responseData;
            } else if ('content' in responseData && Array.isArray(responseData.content)) {
              clients = responseData.content;
            } else if (responseData && typeof responseData === 'object') {
              const anyData = responseData as any;
              if (anyData.clients && Array.isArray(anyData.clients)) {
                clients = anyData.clients;
              }
            }

            console.log(`✅ ${clients.length} client(s) récupéré(s)`);
            return clients;
          }

          console.warn('⚠️ Format de réponse inattendu pour clients:', response.body);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllClients:', error);
          return of([]);
        })
      )
    );
  }

  getAllClientsWithoutPagination(): Observable<any[]> {
    console.log('👥 Récupération de tous les clients (sans pagination)');
    
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(`${environment.apiUrl}/client/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseBody = response.body as ApiResponse<any>;
          
          if (responseBody?.code === 200 && responseBody?.data) {
            let clients: any[] = [];
            const responseData = responseBody.data;
            
            if (responseData && typeof responseData === 'object') {
              if ('content' in responseData && Array.isArray(responseData.content)) {
                clients = responseData.content;
              }
              else if (Array.isArray(responseData)) {
                clients = responseData;
              }
            }
            
            console.log(`✅ ${clients.length} client(s) récupéré(s) pour les selects`);
            return clients;
          }
          
          console.warn('⚠️ Format de réponse inattendu pour clients:', responseBody);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllClientsWithoutPagination:', error);
          return of([]);
        })
      )
    );
  }

  // ==================== RECHERCHE ====================
  
  searchPrestationsPaginated(
    searchTerm: string,
    page: number = 0,
    size: number = 10
  ): Observable<PaginatedApiResponse<Prestation>> {

    console.log(`🔍 Recherche locale prestations: "${searchTerm}" - page ${page + 1}`);
    this.loadingState.next(true);

    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (this.authService.isSupport()) {
      const filialeNom = this.authService.getCurrentUserFiliale();
      if (filialeNom) {
        params = params.set('filiale', filialeNom);
      }
    }

    return this.authenticatedRequest(() =>
      this.http.get<PaginatedApiResponse<Prestation>>(
        `${this.baseUrl}/all`,
        {
          headers: this.getHeaders(),
          params: params,
          observe: 'response'
        }
      ).pipe(
        map(response => {
          const body = response.body as PaginatedApiResponse<Prestation>;

          if (!searchTerm.trim() || !body?.data?.content) {
            return body;
          }

          const searchLower = searchTerm.toLowerCase().trim();

          const filteredContent = body.data.content.filter(prestation =>
            prestation.libelle?.toLowerCase().includes(searchLower) ||
            prestation.agence?.nom?.toLowerCase().includes(searchLower) ||
            prestation.solution?.nom?.toLowerCase().includes(searchLower) ||
            prestation.typePrestation?.libelle?.toLowerCase().includes(searchLower)
          );

          const start = page * size;
          const end = start + size;
          const paginatedContent = filteredContent.slice(start, end);

          return {
            ...body,
            data: {
              ...body.data,
              content: paginatedContent,
              totalElements: filteredContent.length,
              totalPages: Math.ceil(filteredContent.length / size),
              first: page === 0,
              last: page >= Math.ceil(filteredContent.length / size) - 1,
              empty: filteredContent.length === 0
            }
          };
        }),
        tap(() => console.log('✅ Recherche locale réussie')),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      )
    );
  }

  // ==================== OBSERVATIONS ====================
  
  setSelectedPrestation(prestation: Prestation | null): void {
    this.selectedPrestationSubject.next(prestation);
  }

  openObservationPanel(): void {
    this.observationPanelStateSubject.next(true);
  }

  closeObservationPanel(): void {
    this.observationPanelStateSubject.next(false);
  }

  getAllObservations(): Observable<Observation[]> {
    console.log('📝 Récupération de toutes les observations');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Observation[]>>(
        `${this.observationBaseUrl}/allWithoutPagination`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            return response.body.data;
          }
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllObservations:', error);
          return of([]);
        })
      )
    );
  }

  getObservationsByPrestation(prestationId: string): Observable<Observation[]> {
    console.log(`📝 Chargement observations pour prestation ${prestationId}`);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(`${this.observationBaseUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          console.log('📝 Toutes les observations API response:', response.body);

          if (response.body?.code === 200 && response.body?.data) {
            let allData = response.body.data;
            let observations: Observation[] = [];

            if (allData.content && Array.isArray(allData.content)) {
              observations = allData.content;
            } else if (Array.isArray(allData)) {
              observations = allData;
            }

            const filteredObservations = observations.filter((obs: any) => {
              return obs.prestation &&
                (obs.prestation.publicId === prestationId ||
                  (typeof obs.prestation === 'string' && obs.prestation === prestationId));
            });

            console.log(`✅ Observations filtrées pour prestation ${prestationId}:`, filteredObservations);
            return filteredObservations;
          }

          console.warn('⚠️ Format de réponse inattendu:', response.body);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur récupération observations:', error);
          return of([]);
        })
      )
    );
  }

  getObservationsByPrestationV2(prestationId: string): Observable<Observation[]> {
    console.log(`📝 Chargement observations V2 pour prestation ${prestationId}`);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Observation[]>>(`${this.observationBaseUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          console.log('📝 Observations allWithoutPagination:', response.body);

          if (response.body?.code === 200 && response.body?.data && Array.isArray(response.body.data)) {
            const filteredObservations = response.body.data.filter((obs: any) => {
              return obs.prestation &&
                (obs.prestation.publicId === prestationId ||
                  (typeof obs.prestation === 'object' && obs.prestation.id === prestationId) ||
                  (typeof obs.prestation === 'string' && obs.prestation === prestationId));
            });

            console.log(`✅ Observations filtrées (${filteredObservations.length}):`, filteredObservations);
            return filteredObservations;
          }

          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur allWithoutPagination:', error);
          return of([]);
        })
      )
    );
  }

  getObservationById(publicId: string): Observable<Observation> {
    console.log('🔍 Récupération observation par ID:', publicId);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Observation>>(
        `${this.observationBaseUrl}/get/${publicId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            return response.body.data;
          }
          throw new Error('Observation non trouvée');
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createObservation(observation: Observation): Observable<ApiResponse<Observation>> {
    console.log('➕ Création d\'une observation:', observation);

    if (!observation.prestation || !observation.prestation.publicId) {
      return throwError(() => ({
        message: 'Prestation non spécifiée pour l\'observation',
        status: 400
      }));
    }

    if (!observation.libelle || observation.libelle.trim() === '') {
      return throwError(() => ({
        message: 'Le libellé de l\'observation est requis',
        status: 400
      }));
    }

    const observationData = {
      libelle: observation.libelle.trim(),
      date: this.formatDateForApi(observation.date),
      prestation: {
        publicId: observation.prestation.publicId
      },
      description: observation.description || ''
    };

    console.log('📤 Données observation envoyées:', observationData);

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Observation>>(
        `${this.observationBaseUrl}/save`,
        observationData,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Observation créée:', response.body);
          return response.body as ApiResponse<Observation>;
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateObservation(publicId: string, observation: Partial<Observation>): Observable<ApiResponse<Observation>> {
    console.log('✏️ Mise à jour de l\'observation:', publicId, observation);

    return this.getObservationById(publicId).pipe(
      switchMap(existingObservation => {
        const updateData: any = {
          libelle: observation.libelle?.trim(),
          date: observation.date ? this.formatDateForApi(observation.date) : existingObservation.date,
          description: observation.description?.trim() || existingObservation.description || '',
          prestation: existingObservation.prestation
        };

        console.log('📤 Données de mise à jour avec prestation:', updateData);

        return this.authenticatedRequest(() =>
          this.http.put<ApiResponse<Observation>>(
            `${this.observationBaseUrl}/update/${publicId}`,
            updateData,
            {
              headers: this.getHeaders(),
              observe: 'response'
            }
          ).pipe(
            map(response => {
              console.log('✅ Observation mise à jour:', response.body);
              return response.body as ApiResponse<Observation>;
            }),
            catchError(this.handleError.bind(this))
          )
        );
      }),
      catchError((error) => {
        console.error('❌ Erreur récupération observation existante:', error);
        return throwError(() => error);
      })
    );
  }

  deleteObservation(publicId: string): Observable<ApiResponse<any>> {
    console.log('🗑️ Suppression de l\'observation (GET):', publicId);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(
        `${this.observationBaseUrl}/delete/${publicId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Observation supprimée:', response.body);
          return response.body as ApiResponse<any>;
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createObservationForPrestation(prestationId: string, libelle: string, date: Date | string, description?: string): Observable<ApiResponse<Observation>> {
    const observation: Observation = {
      libelle: libelle,
      date: date,
      description: description,
      prestation: { publicId: prestationId }
    };

    return this.createObservation(observation);
  }

  // ==================== MÉTHODES D'AUTRES SERVICES ====================
  
  getAllAgences(): Observable<any[]> {
    console.log('🏢 Récupération des agences');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any[] | Page<any>>>(
        `${environment.apiUrl}/agence/all`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            let agences: any[] = [];
            const responseData = response.body.data;

            if (Array.isArray(responseData)) {
              agences = responseData;
            } else if ('content' in responseData && Array.isArray(responseData.content)) {
              agences = responseData.content;
            } else if (responseData && typeof responseData === 'object') {
              const anyData = responseData as any;
              if (anyData.agences && Array.isArray(anyData.agences)) {
                agences = anyData.agences;
              }
            }

            console.log(`✅ ${agences.length} agence(s) récupérée(s)`);
            return agences;
          }

          console.warn('⚠️ Format de réponse inattendu pour agences:', response.body);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllAgences:', error);
          return of([]);
        })
      )
    );
  }

  getAllSolutions(): Observable<any[]> {
    console.log('🔧 Récupération des solutions');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any[] | Page<any>>>(
        `${environment.apiUrl}/solution/all`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            let solutions: any[] = [];
            const responseData = response.body.data;

            if (Array.isArray(responseData)) {
              solutions = responseData;
            } else if ('content' in responseData && Array.isArray(responseData.content)) {
              solutions = responseData.content;
            } else if (responseData && typeof responseData === 'object') {
              const anyData = responseData as any;
              if (anyData.solutions && Array.isArray(anyData.solutions)) {
                solutions = anyData.solutions;
              }
            }

            console.log(`✅ ${solutions.length} solution(s) récupérée(s)`);
            return solutions;
          }

          console.warn('⚠️ Format de réponse inattendu pour solutions:', response.body);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllSolutions:', error);
          return of([]);
        })
      )
    );
  }

  getAllTypePrestations(): Observable<TypePrestation[]> {
    console.log(`📋 Récupération de TOUS les types de prestation`);

    return this.authenticatedRequest(() => {
      return this.http.get<any>(`${environment.apiUrl}/typePrestation/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('📦 Réponse brute de allWithoutPagination:');
          console.log('Status:', response.status);
          console.log('Body:', response.body);
        }),
        map(response => {
          if (!response.body || response.status !== 200) {
            console.warn('⚠️ Réponse invalide ou vide');
            return [];
          }

          const body = response.body;
          let typesArray: any[] = [];

          if (body.code === 200 && body.data) {
            typesArray = Array.isArray(body.data) ? body.data : [];
            console.log(`✅ Format 1: ${typesArray.length} types chargés via 'data'`);
          } else if (Array.isArray(body)) {
            typesArray = body;
            console.log(`✅ Format 2: ${typesArray.length} types chargés (réponse directe)`);
          } else if (body.data?.content && Array.isArray(body.data.content)) {
            typesArray = body.data.content;
            console.log(`✅ Format 3: ${typesArray.length} types chargés via 'data.content'`);
          }

          const validTypes: TypePrestation[] = [];

          typesArray.forEach((item, index) => {
            if (item && (item.publicId || item.id)) {
              const type: TypePrestation = {
                publicId: item.publicId || item.id.toString(),
                libelle: item.libelle || item.nom || 'Libellé manquant',
                ...(item.categoriePrestation && { categoriePrestation: item.categoriePrestation }),
                ...(item.status && { status: item.status }),
                ...(item.libelle && { libelle: item.libelle }),
                ...(item.createdAt && { createdAt: item.createdAt }),
                ...(item.updatedAt && { updatedAt: item.updatedAt })
              };
              validTypes.push(type);

              if (index < 3) {
                console.log(`   Type ${index + 1}: ${type.libelle} (${type.publicId})`);
              }
            } else {
              console.warn(`⚠️ Élément ${index} ignoré (pas d'identifiant):`, item);
            }
          });

          console.log(`✅ Total: ${validTypes.length} types valides sur ${typesArray.length} éléments`);
          return validTypes;
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllTypePrestations avec allWithoutPagination:', {
            status: error.status,
            message: error.message,
            url: error.url
          });
          return of([]);
        })
      );
    });
  }

  getAllTypePrestationsSimple(page: number = 0, size: number = 100): Observable<TypePrestation[]> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Page<TypePrestation>>>(`${environment.apiUrl}/typePrestation/all`, {
        headers: this.getHeaders(),
        params: new HttpParams()
          .set('page', page.toString())
          .set('size', size.toString()),
        observe: 'response'
      }).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data?.content) {
            return response.body.data.content;
          }
          return [];
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== MÉTHODES PRESTATION ====================
  
  getPrestationsPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Prestation>> {
    console.log(`📄 Chargement prestations - page ${page + 1}, taille: ${size}`);

    this.loadingState.next(true);

    return this.authenticatedRequest(() =>
      this.http.get<PaginatedApiResponse<Prestation>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        params: new HttpParams()
          .set('page', page.toString())
          .set('size', size.toString()),
        observe: 'response'
      }).pipe(
        tap(() => {
          console.log('✅ Prestations paginées récupérées');
        }),
        map(response => response.body as PaginatedApiResponse<Prestation>),
        catchError(this.handleError.bind(this)),
        finalize(() => this.loadingState.next(false))
      )
    );
  }

  getAllRapports(): Observable<RapportDisplay[]> {
    console.log('📋 Récupération de tous les rapports');

    return this.authenticatedRequest(() =>
      this.http.get<RapportAPI[]>(
        `${this.rapportBaseUrl}/all`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.status === 200 && response.body) {
            const rapportsAPI = Array.isArray(response.body) ? response.body : [];
            return rapportsAPI.map(rap => this.convertToDisplayFormat(rap));
          }
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllRapports:', error);
          return of([]);
        })
      )
    );
  }

  // ==================== MÉTHODES UTILITAIRES ====================
  
  exportToExcel(): Observable<Blob> {
    return this.authenticatedRequest(() =>
      this.http.get(
        `${this.baseUrl}/export/excel`,
        {
          headers: this.getHeaders(),
          responseType: 'blob',
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as Blob),
        catchError(this.handleError.bind(this))
      )
    );
  }

  genererExcel(): Observable<{ blob: Blob, fileName: string }> {
    console.log('📥 Téléchargement du modèle Excel');

    return this.authenticatedRequest(() =>
      this.http.get(
        `${this.baseUrl}/genererExcel`,
        {
          headers: this.getHeaders(),
          responseType: 'blob',
          observe: 'response'
        }
      ).pipe(
        map(response => {
          let fileName = `modele_prestation_${new Date().toISOString().split('T')[0]}.xlsx`;
          
          const contentDisposition = response.headers.get('Content-Disposition');
          if (contentDisposition) {
            const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition);
            if (matches != null && matches[1]) {
              fileName = matches[1].replace(/['"]/g, '');
            }
          }
          
          return {
            blob: response.body as Blob,
            fileName: fileName
          };
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getAllPrestationsSimple(): Observable<Prestation[]> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Prestation[] | Page<Prestation>>>(`${this.baseUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            if (Array.isArray(response.body.data)) {
              return response.body.data;
            } else if ('content' in response.body.data && Array.isArray((response.body.data as Page<Prestation>).content)) {
              return (response.body.data as Page<Prestation>).content;
            }
          }
          return [];
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getStatistiquesAgencesByClient(clientPublicId: string): Observable<any> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(
        `${this.baseUrl}/statistiques/client/${clientPublicId}/agences`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<any>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getClientAgenceCount(clientPublicId: string): Observable<number> {
    console.log(`🏢 Récupération nombre d'agences pour client ${clientPublicId}`);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<number>>(
        `${this.baseUrl}/statistiques/client/${clientPublicId}/agences`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data !== undefined) {
            console.log(`✅ Nombre d'agences: ${response.body.data}`);
            return response.body.data;
          }
          return 0;
        }),
        catchError((error) => {
          console.error('❌ Erreur getClientAgenceCount:', error);
          return of(0);
        })
      )
    );
  }

  getAgenceCountForClient(clientPublicId: string): Observable<number> {
    return this.getAllAgences().pipe(
      map(agences => {
        if (!agences || !clientPublicId) return 0;
        return agences.filter(agence =>
          agence.client?.publicId === clientPublicId
        ).length;
      })
    );
  }

  enrichPrestationsWithClientData(prestations: Prestation[]): Observable<Prestation[]> {
    if (!prestations || prestations.length === 0) {
      return of(prestations);
    }

    console.log('🏢 Enrichissement des prestations avec données client et types...');

    return forkJoin({
      agences: this.getAllAgences(),
      types: this.getAllTypePrestations()
    }).pipe(
      map(({ agences, types }) => {
        return prestations.map(prestation => {
          let enrichedPrestation = { ...prestation };

          if (prestation.agence?.publicId) {
            const agenceComplete = agences.find(a => a.publicId === prestation.agence?.publicId);
            if (agenceComplete) {
              enrichedPrestation = {
                ...enrichedPrestation,
                agence: {
                  ...prestation.agence,
                  client: agenceComplete.client
                }
              };
            }
          }

          if (prestation.typePrestation?.publicId) {
            const typeComplete = types.find(t => t.publicId === prestation.typePrestation?.publicId);
            if (typeComplete) {
              enrichedPrestation = {
                ...enrichedPrestation,
                typePrestation: {
                  ...prestation.typePrestation,
                  libelle: typeComplete.libelle || prestation.typePrestation.libelle
                }
              };
            }
          }

          return enrichedPrestation;
        });
      }),
      catchError((error) => {
        console.error('❌ Erreur enrichissement:', error);
        return of(prestations);
      })
    );
  }

  // ==================== MÉTHODES RAPPORT ====================
  
  deleteRapport(publicId: string): Observable<ApiResponse<any>> {
    console.log('🗑️ Suppression rapport:', publicId);

    return this.authenticatedRequest(() =>
      this.http.delete<ApiResponse<any>>(
        `${this.rapportBaseUrl}/${publicId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Rapport supprimé:', response.body);
          return response.body as ApiResponse<any>;
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createRapportWithFile(rapportRequest: RapportRequest): Observable<ApiResponse<RapportAPI>> {
    console.log('➕ Création d\'un rapport avec fichier:', rapportRequest);

    if (!rapportRequest.prestationPublicId || !rapportRequest.typeRapportPublicId || !rapportRequest.file) {
      return throwError(() => ({
        message: 'Données incomplètes pour le rapport',
        status: 400
      }));
    }

    const originalFile = rapportRequest.file;
    const cleanFileName = originalFile.name
      .replace(/\s+/g, '_')
      .replace(/[éèêë]/g, 'e')
      .replace(/[àâä]/g, 'a')
      .replace(/[ôö]/g, 'o')
      .replace(/[ç]/g, 'c')
      .replace(/[^a-zA-Z0-9._-]/g, '');
    
    const cleanedFile = new File([originalFile], cleanFileName, {
      type: originalFile.type,
      lastModified: originalFile.lastModified
    });
    
    const formData = new FormData();
    formData.append('file', cleanedFile, cleanFileName);

    const url = `${this.rapportBaseUrl}?prestationPublicId=${rapportRequest.prestationPublicId}&typeRapportPublicId=${rapportRequest.typeRapportPublicId}`;

    console.log('📤 Envoi rapport avec fichier nettoyé:', {
      url: url,
      originalFileName: originalFile.name,
      cleanedFileName: cleanFileName,
      fileSize: cleanedFile.size,
      fileType: cleanedFile.type
    });

    return this.authenticatedRequest(() =>
      this.http.post(
        url,
        formData,
        {
          headers: {
            'Authorization': `Bearer ${this.tokenService.getToken()}`
          },
          observe: 'response',
          responseType: 'json'
        }
      ).pipe(
        map(response => {
          console.log('✅ Réponse brute du serveur:', {
            status: response.status,
            statusText: response.statusText,
            body: response.body,
            headers: response.headers.keys()
          });
          
          const body = response.body as any;
          
          if (body && body.code !== undefined && body.data !== undefined) {
            console.log('✅ Format ApiResponse standard détecté');
            return body as ApiResponse<RapportAPI>;
          }
          
          if (body && body.publicId) {
            console.log('✅ Format Rapport direct détecté');
            return {
              code: 200,
              description: 'Rapport créé avec succès',
              data: body as RapportAPI
            } as ApiResponse<RapportAPI>;
          }
          
          if (body && (body.message || body.description)) {
            console.log('✅ Format message détecté');
            return {
              code: 200,
              description: body.message || body.description || 'Rapport créé avec succès',
              data: {} as RapportAPI
            } as ApiResponse<RapportAPI>;
          }
          
          if (typeof body === 'string') {
            console.log('✅ Format chaîne de caractères détecté');
            return {
              code: 200,
              description: body,
              data: {} as RapportAPI
            } as ApiResponse<RapportAPI>;
          }
          
          console.log('✅ Succès avec corps inconnu, création d\'une réponse par défaut');
          return {
            code: response.status,
            description: 'Rapport créé avec succès',
            data: body || ({} as RapportAPI)
          } as ApiResponse<RapportAPI>;
        }),
        catchError((error: HttpErrorResponse) => {
          console.error('❌ Erreur HTTP:', {
            status: error.status,
            statusText: error.statusText,
            error: error.error,
            message: error.message
          });
          
          if (error.status === 200) {
            console.log('⚠️ Réponse 200 - Traitée comme succès malgré l\'erreur de parsing');
            
            let parsedBody = null;
            if (typeof error.error === 'string') {
              try {
                parsedBody = JSON.parse(error.error);
                console.log('✅ Corps parsé avec succès:', parsedBody);
              } catch (e) {
                console.log('Impossible de parser le corps:', error.error);
              }
            }
            
            return of({
              code: 200,
              description: 'Rapport créé avec succès',
              data: parsedBody || ({} as RapportAPI)
            } as ApiResponse<RapportAPI>);
          }
          
          return this.handleError(error);
        })
      )
    );
  }

  createRapport(rapportRequest: RapportRequest): Observable<ApiResponse<RapportAPI>> {
    console.log('➕ Création d\'un rapport sans fichier:', rapportRequest);

    if (!rapportRequest.prestationPublicId) {
      return throwError(() => ({
        message: 'Prestation non spécifiée pour le rapport',
        status: 400
      }));
    }

    let url = `${this.rapportBaseUrl}`;
    const params = new URLSearchParams();

    if (rapportRequest.prestationPublicId) {
      params.append('prestationPublicId', rapportRequest.prestationPublicId);
    }

    if (rapportRequest.typeRapportPublicId) {
      params.append('typeRapportPublicId', rapportRequest.typeRapportPublicId);
    }

    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const requestData = {
      titre: rapportRequest.titre?.trim() || 'Rapport',
      description: rapportRequest.description?.trim() || '',
      date: rapportRequest.date ? this.formatDateForApi(rapportRequest.date) : this.formatDateForApi(new Date()),
    };

    console.log('📤 Envoi rapport sans fichier:', {
      url: url,
      data: requestData
    });

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<RapportAPI>>(
        url,
        requestData,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Rapport créé:', response.body);
          return response.body as ApiResponse<RapportAPI>;
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getRapport(publicId: string): Observable<ApiResponse<RapportAPI>> {
    console.log('🔍 Récupération rapport:', publicId);

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<RapportAPI>>(
        `${this.rapportBaseUrl}/${publicId}`,
        {
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<RapportAPI>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getRapportsByPrestation(prestationPublicId: string): Observable<RapportDisplay[]> {
    console.log('📋 Chargement rapports pour prestation:', prestationPublicId);

    const url = `${this.rapportBaseUrl}/prestation/${prestationPublicId}`;
    console.log('🌐 URL appelée:', url);

    return this.authenticatedRequest(() =>
      this.http.get<RapportAPI[]>(url, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          console.log('📥 Réponse API rapports - Status:', response.status);
          console.log('📥 Corps de la réponse:', response.body);

          if (response.status === 200 && response.body) {
            const rapportsAPI = Array.isArray(response.body) ? response.body : [];
            console.log(`✅ ${rapportsAPI.length} rapport(s) reçu(s) de l'API`);

            if (rapportsAPI.length > 0) {
              console.log('📄 Premier rapport API:', rapportsAPI[0]);
            }

            const rapportsDisplay = rapportsAPI.map(rapportAPI => this.convertToDisplayFormat(rapportAPI));
            console.log('📊 Rapports convertis:', rapportsDisplay);
            return rapportsDisplay;
          }

          console.log('📭 Aucun rapport trouvé ou réponse vide');
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur récupération rapports:', {
            status: error.status,
            message: error.message,
            error: error.error
          });
          return of([]);
        })
      )
    );
  }

  private convertToDisplayFormat(rapportAPI: RapportAPI): RapportDisplay {
    console.log('🔄 Conversion rapport API:', rapportAPI);

    const fileName = rapportAPI.fileName || '';

    let titre = 'Rapport';
    if (fileName) {
      titre = fileName.replace(/\.[^/.]+$/, "");
      titre = titre.replace(/[_-]/g, ' ');
      titre = titre.split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
      titre = titre.replace(/\s+/g, ' ');
    }

    let date = '';
    if (rapportAPI.createdAt) {
      date = new Date(rapportAPI.createdAt).toLocaleDateString('fr-FR');
    }

    const rapportDisplay: RapportDisplay = {
      publicId: rapportAPI.publicId,
      titre: titre,
      date: date,
      fichier: fileName,
      fileName: fileName,
      typeRapport: rapportAPI.typeRapport,
      prestation: rapportAPI.prestation,
      createdAt: rapportAPI.createdAt,
      updatedAt: rapportAPI.updatedAt,
      fileUrl: rapportAPI.fileName ? `${this.rapportBaseUrl}/download/${rapportAPI.publicId}` : undefined
    };

    console.log('✅ Rapport converti:', rapportDisplay);
    return rapportDisplay;
  }

  getAllTypeRapports(): Observable<any[]> {
    console.log('📋 Récupération des types de rapport');

    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<any>>(`${environment.apiUrl}/typeRapport/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          if (response.body?.code === 200 && response.body?.data) {
            let data = response.body.data;
            let typesArray: any[] = [];

            if (data.content && Array.isArray(data.content)) {
              typesArray = data.content;
            } else if (Array.isArray(data)) {
              typesArray = data;
            } else if (Array.isArray(response.body.data)) {
              typesArray = response.body.data;
            }

            console.log(`✅ ${typesArray.length} type(s) de rapport chargé(s)`);
            return typesArray;
          }

          console.warn('⚠️ Format de réponse inattendu pour types de rapport:', response.body);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur getAllTypeRapports:', error);
          return of([]);
        })
      )
    );
  }

  downloadRapportFile(publicId: string): Observable<Blob> {
    console.log('📥 Téléchargement fichier rapport:', publicId);

    return this.authenticatedRequest(() =>
      this.http.get(
        `${this.rapportBaseUrl}/download/${publicId}`,
        {
          headers: this.getHeaders(),
          responseType: 'blob',
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Fichier téléchargé');
          return response.body as Blob;
        }),
        catchError((error) => {
          console.error('❌ Erreur téléchargement:', error);
          return throwError(() => error);
        })
      )
    );
  }

  getTypesRapport(): Observable<any[]> {
    console.log('📋 Récupération des types de rapport (alternative)');

    return this.authenticatedRequest(() =>
      this.http.get<any>(`${environment.apiUrl}/typeRapport/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          console.log('📦 Réponse types rapport:', response.body);

          if (!response.body || response.status !== 200) {
            return [];
          }

          const body = response.body;
          let typesArray: any[] = [];

          if (body.code === 200 && body.data) {
            typesArray = Array.isArray(body.data) ? body.data : [];
            console.log(`✅ Format 1: ${typesArray.length} types chargés via 'data'`);
          }
          else if (Array.isArray(body)) {
            typesArray = body;
            console.log(`✅ Format 2: ${typesArray.length} types chargés (réponse directe)`);
          }
          else if (body.data?.content && Array.isArray(body.data.content)) {
            typesArray = body.data.content;
            console.log(`✅ Format 3: ${typesArray.length} types chargés via 'data.content'`);
          }

          const validTypes = typesArray.map(item => ({
            publicId: item.publicId || item.id?.toString(),
            libelle: item.libelle || item.nom || 'Type sans nom',
            description: item.description || '',
            status: item.status || 'ACTIF',
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          }));

          console.log(`✅ Total: ${validTypes.length} types valides`);
          return validTypes;
        }),
        catchError((error) => {
          console.error('❌ Erreur getTypesRapport:', error);
          return of([]);
        })
      )
    );
  }

  uploadRapportFile(rapportFile: File): Observable<ApiResponse<any>> {
    const formData = new FormData();
    formData.append('file', rapportFile);

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<any>>(
        `${this.rapportBaseUrl}/upload`,
        formData,
        {
          headers: new HttpHeaders({
            'Authorization': `Bearer ${this.tokenService.getToken()}`
          }),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<any>),
        catchError(this.handleError.bind(this))
      )
    );
  }
}