import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { Agence, AgenceRequest } from '../Model/agence';
import { ApiResponse } from '../Model/filial';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
// Interface pour les statistiques des agences
interface AgenceStatistics {
  total: number;
  sieges: number;
  parClient: { [key: string]: number };
}

@Injectable({
  providedIn: 'root'
})
export class AgenceService {
  private apiUrl = `${environment.apiUrl}/agence`;
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  
  authError$ = this.authErrorSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🏛️ AgenceService initialisé');
  }


  

  // Méthode améliorée pour obtenir les headers avec gestion de token
  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });

    if (token) {
      // Vérifier si le token est expiré
      if (this.isTokenExpired()) {
        console.warn('🔴 Token expiré détecté dans AgenceService');
        this.handleAuthError('Token expiré');
        return headers;
      }
      
      headers = headers.set('Authorization', `Bearer ${token}`);
      console.log('✅ Token JWT ajouté aux headers (AgenceService)');
    } else {
      console.warn('⚠️ Aucun token d\'authentification trouvé pour AgenceService');
    }

    return headers;
  }

  // Vérifier si le token est expiré
  private isTokenExpired(): boolean {
    const token = this.tokenService.getToken();
    if (!token) {
      return true;
    }
    
    try {
      const expired = this.tokenService.isTokenExpired();
      return expired === true;
    } catch (error) {
      console.error('❌ Erreur lors de la vérification du token:', error);
      return true;
    }
  }

  // Gérer les erreurs d'authentification
  private handleAuthError(message: string): void {
    console.error('🔴 Erreur d\'authentification AgenceService:', message);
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
          service: 'agence'
        }
      });
    }, 500);
  }

  // Tenter de rafraîchir le token
  private tryRefreshToken(): Observable<boolean> {
    const refreshToken = this.tokenService.getRefreshToken();
    
    if (!refreshToken) {
      console.log('⚠️ Aucun refresh token disponible pour AgenceService');
      return of(false);
    }

    return this.http.post<any>(`${environment.apiUrl}/auth/refresh-token`, {
      refreshToken: refreshToken
    }).pipe(
      tap(response => {
        if (response?.token) {
          console.log('🔄 Token rafraîchi avec succès pour AgenceService');
          this.tokenService.saveToken(response.token);
          if (response.refreshToken) {
            this.tokenService.saveRefreshToken(response.refreshToken);
          }
        }
      }),
      map(response => !!response?.token),
      catchError(error => {
        console.error('❌ Erreur lors du rafraîchissement du token (AgenceService):', error);
        this.tokenService.clearAll();
        return of(false);
      })
    );
  }

  // Wrapper pour gérer les requêtes avec réessai d'authentification
  private authenticatedRequest<T>(
    requestFn: () => Observable<T>,
    retryCount = 1
  ): Observable<T> {
    return requestFn().pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401 && retryCount > 0) {
          console.log('🔄 Tentative de rafraîchissement du token pour AgenceService...');
          
          return this.tryRefreshToken().pipe(
            switchMap(refreshSuccess => {
              if (refreshSuccess) {
                console.log('✅ Token rafraîchi, réessai de la requête AgenceService...');
                return requestFn();
              } else {
                this.handleAuthError('Session expirée. Veuillez vous reconnecter.');
                return throwError(() => error);
              }
            }),
            catchError(refreshError => {
              this.handleAuthError('Impossible de rafraîchir la session');
              return throwError(() => refreshError);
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

  // Gestion des erreurs améliorée
  private handleError(error: HttpErrorResponse): Observable<never> {
    console.group('❌ Erreur API AgenceService');
    console.error('Status:', error.status);
    console.error('Status Text:', error.statusText);
    console.error('URL:', error.url);
    console.error('Error Details:', error.error);
    console.groupEnd();
    
    let errorMessage = 'Une erreur est survenue';
    
    if (error.error instanceof ErrorEvent) {
      errorMessage = `Erreur client: ${error.error.message}`;
    } else {
      const backendError = error.error;
      
      if (backendError?.description) {
        errorMessage = backendError.description;
      } else if (backendError?.message) {
        errorMessage = backendError.message;
      } else if (backendError?.error) {
        errorMessage = backendError.error;
      } else if (error.statusText) {
        errorMessage = error.statusText;
      }
      
      switch (error.status) {
        case 0:
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez votre connexion réseau.';
          break;
        case 400:
          errorMessage = errorMessage || 'Données invalides envoyées au serveur';
          if (backendError?.errors) {
            errorMessage += '\n' + Object.values(backendError.errors).join(', ');
          }
          break;
        case 401:
          errorMessage = 'Session expirée';
          break;
        case 403:
          errorMessage = 'Accès refusé. Vous n\'avez pas les permissions nécessaires.';
          break;
        case 404:
          errorMessage = 'Agence non trouvée.';
          break;
        case 409:
          errorMessage = 'Cette agence existe déjà.';
          break;
        case 422:
          errorMessage = 'Données de requête non valides.';
          break;
        case 500:
          errorMessage = 'Erreur interne du serveur. Veuillez réessayer plus tard.';
          if (backendError?.description) {
            errorMessage += `\nDétails: ${backendError.description}`;
          }
          break;
      }
    }
    
    return throwError(() => ({
      message: errorMessage,
      originalError: error,
      status: error.status
    }));
  }

  // Formatage des données pour l'API
  private formatAgenceData(agenceData: AgenceRequest): any {
    console.log('📝 Formatage des données agence:', agenceData);
    
    const formattedData = {
      nom: agenceData.nom?.trim(),
      telephone: agenceData.telephone?.trim(),
      email: agenceData.email?.trim(),
      siege: agenceData.siege || false,
      client: agenceData.clientPublicId ? {
        publicId: agenceData.clientPublicId
      } : null
    };
    
    console.log('✅ Données formatées:', formattedData);
    return formattedData;
  }

  // ==================== CRUD METHODS ====================

  // Récupérer toutes les agences
  getAllAgences(): Observable<ApiResponse<Agence[]>> {
    console.log('📋 Récupération de toutes les agences');
    
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Agence[]>>(`${this.apiUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ getAllAgences réussi, status:', response.status);
          console.log('📊 Nombre d\'agences:', response.body?.data?.length || 0);
        }),
        map(response => response.body as ApiResponse<Agence[]>),
        catchError(this.handleError)
      )
    );
  }

  // Récupérer une agence par publicId
  getAgenceByPublicId(publicId: string): Observable<ApiResponse<Agence>> {
    console.log('🔍 Récupération de l\'agence:', publicId);
    
    return this.authenticatedRequest(() => 
      this.http.get<ApiResponse<Agence>>(`${this.apiUrl}/get/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Agence récupérée:', response.body?.data?.nom);
        }),
        map(response => response.body as ApiResponse<Agence>),
        catchError(this.handleError)
      )
    );
  }

  // Créer une nouvelle agence
  createAgence(agenceData: AgenceRequest): Observable<ApiResponse<Agence>> {
    const formattedData = this.formatAgenceData(agenceData);
    
    console.log('➕ Création d\'une agence:', formattedData);
    
    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Agence>>(
        `${this.apiUrl}/save`,
        formattedData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Agence créée avec succès, status:', response.status);
          console.log('📋 Agence créée:', response.body?.data);
        }),
        map(response => response.body as ApiResponse<Agence>),
        catchError(this.handleError)
      )
    );
  }

  // Mettre à jour une agence
  updateAgence(publicId: string, agenceData: AgenceRequest): Observable<ApiResponse<Agence>> {
    const formattedData = this.formatAgenceData(agenceData);
    
    console.log('✏️ Mise à jour de l\'agence:', publicId, 'avec:', formattedData);
    
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Agence>>(
        `${this.apiUrl}/update/${publicId}`,
        formattedData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Agence mise à jour, status:', response.status);
          console.log('📋 Agence mise à jour:', response.body?.data);
        }),
        map(response => response.body as ApiResponse<Agence>),
        catchError(this.handleError)
      )
    );
  }

  // Supprimer une agence
  deleteAgence(publicId: string): Observable<ApiResponse<void>> {
    console.log('🗑️ Suppression de l\'agence:', publicId);
    
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<void>>(
        `${this.apiUrl}/delete/${publicId}`,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        tap(response => {
          console.log('✅ Agence supprimée avec succès, status:', response.status);
        }),
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError)
      )
    );
  }

  // ==================== UTILITY METHODS ====================

  // Rechercher des agences
  searchAgences(searchTerm: string): Observable<ApiResponse<Agence[]>> {
    console.log('🔎 Recherche d\'agences:', searchTerm);
    
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Agence[]>>(
        `${this.apiUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: new HttpParams().set('q', searchTerm)
        }
      ).pipe(
        tap(response => {
          console.log('✅ Résultats de recherche:', response.data?.length || 0, 'agences');
        }),
        catchError(this.handleError)
      )
    );
  }

  // Recherche avancée d'agences
  advancedAgenceSearch(criteria: {
    nom?: string;
    email?: string;
    telephone?: string;
    siege?: boolean;
    clientPublicId?: string;
  }): Observable<ApiResponse<Agence[]>> {
    console.log('🔍 Recherche avancée d\'agences:', criteria);
    
    let params = new HttpParams();
    if (criteria.nom) params = params.set('nom', criteria.nom);
    if (criteria.email) params = params.set('email', criteria.email);
    if (criteria.telephone) params = params.set('telephone', criteria.telephone);
    if (criteria.siege !== undefined) params = params.set('siege', criteria.siege.toString());
    if (criteria.clientPublicId) params = params.set('clientPublicId', criteria.clientPublicId);
    
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Agence[]>>(
        `${this.apiUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: params
        }
      ).pipe(
        tap(response => {
          console.log('✅ Résultats de recherche avancée:', response.data?.length || 0, 'agences');
        }),
        catchError(this.handleError)
      )
    );
  }

  // Tester la connexion
  testConnection(): Observable<any> {
    console.log('🧪 Test de connexion AgenceService...');
    
    return this.http.get(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      tap(response => {
        console.log('✅ Test connexion AgenceService réussi - Status:', response.status);
      }),
      catchError(this.handleError)
    );
  }

  // Vérifier la santé de l'API
  checkApiHealth(): Observable<boolean> {
    return this.http.head(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const isHealthy = response.status === 200;
        console.log('🏥 Santé de l\'API AgenceService:', isHealthy ? '✅ OK' : '❌ KO');
        return isHealthy;
      }),
      catchError(() => {
        console.log('🏥 Santé de l\'API AgenceService: ❌ KO');
        return of(false);
      })
    );
  }

  // Vérifier si l'utilisateur est authentifié
  isAuthenticated(): boolean {
    const token = this.tokenService.getToken();
    if (!token) {
      return false;
    }
    
    const expired = this.isTokenExpired();
    console.log('🔐 AgenceService - Utilisateur authentifié:', !expired);
    return !expired;
  }

  // Débuguer l'état d'authentification
  debugAuthStatus(): void {
    console.group('🔍 Debug Authentification AgenceService');
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Token expiré:', this.isTokenExpired());
    console.log('Refresh Token présent:', !!this.tokenService.getRefreshToken());
    this.tokenService.debugTokenInfo();
    console.groupEnd();
  }

  // Filtrer les agences par client
  getAgencesByClient(clientPublicId: string): Observable<ApiResponse<Agence[]>> {
    console.log('👤 Filtrage des agences par client:', clientPublicId);
    
    return this.getAllAgences().pipe(
      map((response: ApiResponse<Agence[]>) => {
        if (response.code === 200 && Array.isArray(response.data)) {
          const filteredAgences = response.data.filter((agence: any) => 
            agence.client?.publicId === clientPublicId
          );
          console.log(`📊 Agences pour le client ${clientPublicId}:`, filteredAgences.length);
          return {
            ...response,
            data: filteredAgences
          } as ApiResponse<Agence[]>;
        }
        return response;
      }),
      catchError(error => {
        console.error('❌ Erreur lors du filtrage par client:', error);
        return throwError(() => error);
      })
    );
  }

  // Obtenir l'agence siège d'un client - CORRIGÉ
  getSiegeAgenceForClient(clientPublicId: string): Observable<ApiResponse<Agence | null>> {
    console.log('🏢 Recherche de l\'agence siège pour le client:', clientPublicId);
    
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Agence[]>>(
        `${this.apiUrl}/search`, 
        {
          headers: this.getHeaders(),
          params: new HttpParams()
            .set('clientPublicId', clientPublicId)
            .set('siege', 'true')
        }
      ).pipe(
        tap(response => {
          console.log('✅ Résultats de recherche siège:', response.data?.length || 0, 'agences');
        }),
        map(response => {
          if (response.data && response.data.length > 0) {
            return {
              code: 200,
              message: 'Agence siège trouvée',
              description: 'Agence siège récupérée avec succès',
              data: response.data[0]
            } as ApiResponse<Agence>;
          }
          // Retourner une réponse avec description vide
          return {
            code: 404,
            message: 'Aucune agence siège trouvée',
            description: 'Aucune agence siège n\'a été trouvée pour ce client',
            data: null
          } as ApiResponse<null>;
        }),
        catchError(this.handleError)
      )
    );
  }

  // Obtenir les statistiques des agences
  getAgenceStatistics(): Observable<AgenceStatistics> {
    return this.getAllAgences().pipe(
      map((response: ApiResponse<Agence[]>) => {
        if (response.code === 200 && Array.isArray(response.data)) {
          const agences: any[] = response.data;
          const total = agences.length;
          const sieges = agences.filter((a: any) => a.siege).length;
          
          const parClient: { [key: string]: number } = {};
          
          agences.forEach((agence: any) => {
            const clientNom = agence.client?.nom || 'Aucun client';
            parClient[clientNom] = (parClient[clientNom] || 0) + 1;
          });
          
          console.log('📊 Statistiques agences calculées');
          return {
            total,
            sieges,
            parClient
          };
        }
        return {
          total: 0,
          sieges: 0,
          parClient: {}
        };
      }),
      catchError(error => {
        console.error('❌ Erreur lors du calcul des statistiques:', error);
        return of({
          total: 0,
          sieges: 0,
          parClient: {}
        });
      })
    );
  }

  // Vérifier si un email d'agence existe déjà
  checkEmailExists(email: string): Observable<boolean> {
    console.log('📧 Vérification de l\'email:', email);
    
    return this.getAllAgences().pipe(
      map((response: ApiResponse<Agence[]>) => {
        if (response.code === 200 && Array.isArray(response.data)) {
          const exists = response.data.some((agence: any) => 
            agence.email?.toLowerCase() === email.toLowerCase()
          );
          console.log('Email existe déjà:', exists);
          return exists;
        }
        return false;
      }),
      catchError(error => {
        console.error('❌ Erreur lors de la vérification de l\'email:', error);
        return of(false);
      })
    );
  }

  // Vérifier si un téléphone d'agence existe déjà
  checkTelephoneExists(telephone: string): Observable<boolean> {
    console.log('📱 Vérification du téléphone:', telephone);
    
    return this.getAllAgences().pipe(
      map((response: ApiResponse<Agence[]>) => {
        if (response.code === 200 && Array.isArray(response.data)) {
          const exists = response.data.some((agence: any) => 
            agence.telephone?.replace(/\s/g, '') === telephone.replace(/\s/g, '')
          );
          console.log('Téléphone existe déjà:', exists);
          return exists;
        }
        return false;
      }),
      catchError(error => {
        console.error('❌ Erreur lors de la vérification du téléphone:', error);
        return of(false);
      })
    );
  }
}