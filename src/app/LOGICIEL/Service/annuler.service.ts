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
  statut: string;  // ← Seulement celui-ci
  versionSolution: string;
  priorite: string;
  planificateurs: string;
  force: boolean;
}



@Injectable({
  providedIn: 'root'
})
export class AnnulerService {

 private baseUrl = `${environment.apiUrl}/prestation`;
  private observationBaseUrl = `${environment.apiUrl}/observation`;
  private rapportBaseUrl = `${environment.apiUrl}/rapport`;

  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();

  // Sujet pour le panier
  private panierSubject = new BehaviorSubject<PrestationPanierItem[]>([]);
  panier$ = this.panierSubject.asObservable();

  // Sujets pour la pagination
  private loadingState = new BehaviorSubject<boolean>(false);
  loadingState$ = this.loadingState.asObservable();

  // Sujets pour les observations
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
        catchError(this.handleError)
      )
    );
  }

  // ==================== MÉTHODES CRUD PRESTATION ====================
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
    // Nouveaux champs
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
      catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
      )
    );
  }


/**
 * Crée des prestations multiples avec vérification préalable
 * Cette méthode inclut le paramètre force pour contourner les vérifications
 */
/**
 * Crée des prestations multiples avec vérification préalable
 * Cette méthode inclut le paramètre force pour contourner les vérifications
 */
createPrestationsMultipleWithCheck(request: PrestationMultipleRequest, force: boolean = false): Observable<ApiResponse<Prestation[]>> {
  const userName = this.getCurrentUserName();
  const currentUser = this.authService.getCurrentUser();

  // Construction de l'URL avec le paramètre force
  const url = `${this.baseUrl}/savePrestationSolutionAgenceUpdate`;
  
  // Construction du corps de la requête au format SavePrestationSolutionAgenceUpdateRequest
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
    // Essayons EN_COURS au lieu de EN_ATTENTE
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
      catchError(error => {
        console.log('❌ Erreur capturée dans le service:', error);
        
        // Log the full error response to see what the server returns
        if (error.error) {
          console.log('❌ Error body (full):', JSON.stringify(error.error, null, 2));
          
          // Try to parse if it's a string
          if (typeof error.error === 'string') {
            try {
              const parsed = JSON.parse(error.error);
              console.log('❌ Parsed error (full):', JSON.stringify(parsed, null, 2));
            } catch (e) {
              console.log('❌ Raw error string:', error.error);
            }
          }
        }
        
        // IMPORTANT: On propage l'erreur avec son statut et son corps
        // pour qu'elle soit traitée dans le composant
        return throwError(() => ({
          status: error.status,
          error: error.error,
          message: error.message
        }));
      })
    )
  );
}
// Also update the createPrestationsMultiple method:
createPrestationsMultiple(request: PrestationMultipleRequest): Observable<ApiResponse<Prestation[]>> {
  const userName = this.getCurrentUserName();
  const currentUser = this.authService.getCurrentUser();

  // Créer une requête pour chaque item - pour l'endpoint /save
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
      statut: 'EN_ATTENTE', // Statut requis
      valide: false,
      cloture: false,
      dateCloture: null,
      // Nouveaux champs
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
        map(response => response)
      )
    );
  });

  return forkJoin(requests).pipe(
    map(responses => ({
      code: 200,
      description: `${responses.length} prestation(s) créée(s) avec succès`,
      data: responses.map(r => r.data)
    })),
    catchError(error => {
      console.error('❌ Erreur création multiple:', error);
      return this.handleError(error);
    })
  );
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

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API PrestationService:', error);

    let errorMessage = 'Une erreur est survenue';

    if (error.error instanceof ErrorEvent) {
      errorMessage = `Erreur client: ${error.error.message}`;
    } else {
      const backendError = error.error;

      if (backendError?.description) {
        errorMessage = backendError.description;
      } else if (backendError?.message) {
        errorMessage = backendError.message;
      } else if (error.statusText) {
        errorMessage = error.statusText;
      }

      switch (error.status) {
        case 0:
          errorMessage = 'Impossible de se connecter au serveur';
          break;
        case 400:
          errorMessage = errorMessage || 'Données invalides';
          break;
        case 401:
          errorMessage = 'Session expirée';
          break;
        case 403:
          errorMessage = 'Accès refusé';
          break;
        case 404:
          errorMessage = 'Ressource non trouvée';
          break;
        case 409:
          errorMessage = 'Cette prestation existe déjà';
          break;
        case 422:
          errorMessage = 'Données non valides';
          break;
        case 500:
          errorMessage = 'Erreur interne du serveur';
          break;
      }
    }

    return throwError(() => ({
      message: errorMessage,
      originalError: error,
      status: error.status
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

  // ==================== MÉTHODES POUR LE FILTRAGE PAR RÔLE ====================
  // Méthode principale pour récupérer toutes les prestations avec filtrage par rôle
  getAllPrestationsPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Prestation>> {
    // Si l'utilisateur est CE, récupérer seulement les prestations de ses clients
    if (this.authService.isCE()) {
      return this.getPrestationsByCE(page, size);
    }


    // Si l'utilisateur est SUPPORT, récupérer seulement les prestations de sa filiale
   

    // Sinon (ADMIN, DGAP, DSL), récupérer toutes les prestations
    return this.getPrestationsPaginated(page, size);
  }


  /**
   * Récupère toutes les observations
   */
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
        catchError(error => {
          console.error('❌ Erreur getAllObservations:', error);
          return of([]);
        })
      )
    );
  }


  /**
   * Récupère tous les rapports
   */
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
        catchError(error => {
          console.error('❌ Erreur getAllRapports:', error);
          return of([]);
        })
      )
    );
  }
  // Méthode pour récupérer les prestations par CE (ses clients)
  public getPrestationsByCE(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Prestation>> {
    console.log(`🎯 Chargement prestations CE via /pageableTest - page ${page}, size ${size}`);

    const currentUser = this.authService.getCurrentUser();

    if (!currentUser || !currentUser.publicId) {
      console.error('❌ Utilisateur CE non trouvé ou sans publicId');
      return of(this.createEmptyResponse(page, size));
    }

    console.log(`👤 CE publicId: ${currentUser.publicId}`);

    // Créer les paramètres pour l'endpoint /pageableTest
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
          hasDataProperty: !!response.data, // Ce sera probablement false
          totalElements: response.totalElements,
          keys: Object.keys(response)
        });
      }),
      map(response => {
        // CORRECTION IMPORTANTE : L'API retourne directement la structure paginée
        // Pas de wrapper "data" ni "code"/"description"

        // Si la réponse est directement la structure Spring Page
        if (response.content !== undefined) {
          console.log('✅ Format Spring Page détecté');

          // Filtrer pour le CE si nécessaire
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

        // Si la réponse a un wrapper "data" (ancien format)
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
      catchError(error => {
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

    // IMPORTANT: D'après votre JSON, je vois que les clients ont un champ "userIntervenants"
    // qui contient une liste d'IDs séparés par des virgules
    // Exemple: "userIntervenants": "99250abd-46e0-414c-ab59-6cf5fcfe9887,71f6779c-1620-48e6-920d-d3ac265ea7b9,eb78e6dd-9095-4273-8dcc-c7ae663bf819,..."

    const filtered = prestations.filter(prestation => {
      if (!prestation.agence?.client) return false;

      const client = prestation.agence.client;
      const userIntervenants = client.userIntervenants;

      // Vérifier si cePublicId est dans la liste des userIntervenants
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

    // Pour debug, si aucun filtre ne correspond, retourner tout
    if (filtered.length === 0) {
      console.warn('⚠️ Aucune prestation filtrée. Retour de toutes pour debug.');
      return prestations;
    }

    return filtered;
  }

  // Méthode pour convertir la réponse paginée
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

  // Fallback à l'ancienne méthode si nécessaire
  private fallbackToOldMethod(
    cePublicId: string,
    page: number,
    size: number
  ): Observable<PaginatedApiResponse<Prestation>> {
    console.log('🔄 Tentative avec ancienne méthode...');

    // Essayez l'ancien endpoint si le nouveau ne fonctionne pas
    return this.http.get<any>(
      `${this.baseUrl}/allPrestationByClient/${cePublicId}`,
      {
        headers: this.getHeaders(),
        params: new HttpParams()
          .set('page', page.toString())
          .set('size', size.toString())
      }
    ).pipe(
      map(response => {
        console.log('✅ Ancienne méthode fonctionne');
        return this.convertPageResponse(response, page, size);
      }),
      catchError(fallbackError => {
        console.error('❌ Les deux méthodes ont échoué');
        return of(this.createEmptyResponse(page, size));
      })
    );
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
      catchError(fallbackError => {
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




  // Méthode pour récupérer les prestations par filiale de l'utilisateur connecté (SUPPORT)
 

  // Méthode pour récupérer les prestations par nom de filiale
 



  // Méthode pour récupérer les prestations d'un client spécifique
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

          // LOG COMPLET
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
        catchError(error => {
          console.error('❌ Erreur HTTP:', error);
          console.error('❌ Status:', error.status);
          console.error('❌ Message:', error.message);
          console.error('❌ Error body:', error.error);
          return of([]);
        })
      )
    );
  }


  // ==================== MÉTHODES SOLUTIONS PAR CLIENT ====================
  // ==================== MÉTHODES SOLUTIONS PAR CLIENT ====================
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
        catchError(error => {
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
            // Gérer différents formats de réponse
            if (Array.isArray(data)) {
              console.log(`✅ ${data.length} associations Client-Solution trouvées`);
              return data;
            }
          }
          return [];
        }),
        catchError(error => {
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
        // Filtrer les associations pour ce client
        const clientSolutionsFiltered = clientSolutions.filter(cs =>
          cs.client?.publicId === clientId ||
          cs.client?.id?.toString() === clientId ||
          cs.clientPublicId === clientId
        );

        // Extraire les solutions de ces associations
        const solutions = clientSolutionsFiltered
          .map(cs => cs.solution)
          .filter(solution => solution != null);

        console.log(`✅ ${solutions.length} solutions trouvées pour le client ${clientId} via ClientSolution`);
        return solutions;
      }),
      catchError(error => {
        console.error(`❌ Erreur getSolutionsByClientId:`, error);
        return of([]);
      })
    );
  }

  // ==================== MÉTHODES CLIENTS ====================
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

            // Gérer différents formats de réponse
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
        catchError(error => {
          console.error('❌ Erreur getAllClients:', error);
          return of([]);
        })
      )
    );
  }


  // Méthode de recherche avec filtrage par rôle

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

  // Gestion SUPPORT (filtrage serveur minimal)
  if (this.authService.isSupport()) {
    const filialeNom = this.authService.getCurrentUserFiliale();
    if (filialeNom) {
      params = params.set('filiale', filialeNom);
    }
  }

  // 👉 Toujours appeler /all (plus de /search)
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

        // 🔍 Si pas de recherche → retourner directement
        if (!searchTerm.trim() || !body?.data?.content) {
          return body;
        }

        const searchLower = searchTerm.toLowerCase().trim();

        // 🔎 Filtrage côté client
        const filteredContent = body.data.content.filter(prestation =>
          prestation.libelle?.toLowerCase().includes(searchLower) ||
          prestation.agence?.nom?.toLowerCase().includes(searchLower) ||
          prestation.solution?.nom?.toLowerCase().includes(searchLower) ||
          prestation.typePrestation?.libelle?.toLowerCase().includes(searchLower)
        );

        // 📊 Pagination manuelle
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
      catchError(this.handleError),
      finalize(() => this.loadingState.next(false))
    )
  );
}



  // ==================== MÉTHODES EXISTANTES (OBSERVATIONS) ====================
  setSelectedPrestation(prestation: Prestation | null): void {
    this.selectedPrestationSubject.next(prestation);
  }

  openObservationPanel(): void {
    this.observationPanelStateSubject.next(true);
  }

  closeObservationPanel(): void {
    this.observationPanelStateSubject.next(false);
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
        catchError(error => {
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
        catchError(error => {
          console.error('❌ Erreur allWithoutPagination:', error);
          return of([]);
        })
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
        catchError(this.handleError)
      )
    );
  }

  private formatDateForApi(date: string | Date): string {
    if (!date) return new Date().toISOString();

    let dateObj: Date;

    if (typeof date === 'string') {
      // Si c'est déjà au format ISO
      if (date.includes('T')) {
        dateObj = new Date(date);
      } else {
        // Si c'est au format YYYY-MM-DD
        dateObj = new Date(date + 'T00:00:00');
      }
    } else {
      dateObj = date;
    }

    // Format ISO standard
    return dateObj.toISOString();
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
            catchError(this.handleError)
          )
        );
      }),
      catchError(error => {
        console.error('❌ Erreur récupération observation existante:', error);
        return throwError(() => error);
      })
    );
  }


  // Méthode pour mettre à jour une prestation
  // Méthode pour mettre à jour une prestation
  // ==================== MÉTHODES PRESTATION ====================
  // Méthode pour mettre à jour une prestation
updatePrestationV2(publicId: string, prestationData: any): Observable<ApiResponse<Prestation>> {
  const userName = this.getCurrentUserName();
  const currentUser = this.authService.getCurrentUser();
  const userId = currentUser?.id || null;

  console.log('✏️ Mise à jour de la prestation (V2):', publicId, prestationData);

  // Préparer les données dans le format attendu par l'API
  const preparedData = {
    libelle: prestationData.libelle?.trim() || '',
    nom: userName,
    prenom: prestationData.prenom?.trim() || '',
    dateDebut: this.formatDateForApi(prestationData.dateDebut),
    dateFin: prestationData.dateFin ? this.formatDateForApi(prestationData.dateFin) : null,
    // STATUT IS REQUIRED per Swagger
    statut: prestationData.statut || 'EN_ATTENTE',
    solution: { publicId: prestationData.solutionId },
    typePrestation: {
      publicId: prestationData.typePrestationId,
      libelle: prestationData.typePrestationLibelle || ''
    },
    agence: { publicId: prestationData.agenceId },
    // Nouveaux champs
    versionSolution: prestationData.versionSolution || '',
    planificateurs: prestationData.planificateurs || '',
    realisateurs: prestationData.realisateurs || '',
    priorite: prestationData.priorite || 'NON_URGENT',
    clientNom: prestationData.clientNom || '',
    userId: userId,
    // Champs existants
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
      catchError(this.handleError)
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
        catchError(this.handleError)
      )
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
        catchError(this.handleError)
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

            // Gérer différents formats de réponse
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
        catchError(error => {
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

            // Gérer différents formats de réponse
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
        catchError(error => {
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
        catchError(error => {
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
        catchError(this.handleError),
        finalize(() => this.loadingState.next(false))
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(error => {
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
      catchError(error => {
        console.error('❌ Erreur enrichissement:', error);
        return of(prestations);
      })
    );
  }

  // ==================== MÉTHODES RAPPORT ====================
  createRapportWithFile(rapportRequest: RapportRequest): Observable<ApiResponse<RapportAPI>> {
    console.log('➕ Création d\'un rapport:', rapportRequest);

    if (!rapportRequest.prestationPublicId || !rapportRequest.typeRapportPublicId || !rapportRequest.file) {
      return throwError(() => ({
        message: 'Données incomplètes pour le rapport',
        status: 400
      }));
    }

    const formData = new FormData();
    formData.append('file', rapportRequest.file, rapportRequest.file.name);

    const url = `${this.rapportBaseUrl}?prestationPublicId=${rapportRequest.prestationPublicId}&typeRapportPublicId=${rapportRequest.typeRapportPublicId}`;

    console.log('📤 Envoi rapport:', {
      url: url,
      fileName: rapportRequest.file.name,
      prestationId: rapportRequest.prestationPublicId,
      typeRapportId: rapportRequest.typeRapportPublicId
    });

    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<RapportAPI>>(
        url,
        formData,
        {
          headers: new HttpHeaders({
            'Authorization': `Bearer ${this.tokenService.getToken()}`
          }),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Rapport créé:', response.body);
          return response.body as ApiResponse<RapportAPI>;
        }),
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(this.handleError)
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
        catchError(error => {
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
        catchError(error => {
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
        catchError(error => {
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
        catchError(error => {
          console.error('❌ Erreur getTypesRapport:', error);
          return of([]);
        })
      )
    );
  }

  // ==================== MÉTHODES POUR LES TYPE PRESTATIONS ====================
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
        catchError(this.handleError)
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
        catchError(this.handleError)
      )
    );
  }


  
// Dans realisation.service.ts - Ajoutez cette méthode
prolongerPrestation(publicId: string, dateProlonger: string): Observable<ApiResponse<Prestation>> {
  console.log('📅 Prolongation de la prestation:', publicId, 'jusqu\'au:', dateProlonger);

  return this.authenticatedRequest(() =>
    this.http.put<ApiResponse<Prestation>>(
      `${this.baseUrl}/prolongerPrestation/${publicId}`,
      { dateProlonger: dateProlonger },  // Corps de la requête
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      map(response => response.body as ApiResponse<Prestation>),
      catchError(this.handleError)
    )
  );
}

// Dans PrestationService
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
      catchError(this.handleError)
    )
  );
}

annulerPrestation(publicId: string): Observable<ApiResponse<Prestation>> {
  console.log('⏹️ Annulation de la prestation:', publicId);

  return this.authenticatedRequest(() =>
    this.http.put<ApiResponse<Prestation>>(
      `${this.baseUrl}/annulerPrestation/${publicId}`,
      {},
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      map(response => response.body as ApiResponse<Prestation>),
      catchError(this.handleError)
    )
  );
}
}
