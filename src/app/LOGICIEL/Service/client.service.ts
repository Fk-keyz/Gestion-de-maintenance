import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, throwError, of } from 'rxjs';
import { catchError, tap, map, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { Agence, AgenceRequest, Ville } from '../Model/agence';
import { ApiResponse } from '../Model/filial';
import { TokenService } from '../PAGES/Auth/token.service';
import { 
  Client, 
  Page, 
  PaginationParams, 
  Solution, 
  ClientDetails, 
  Repondant,
  UserIntervenant,
  ClientSolution,
  ClientSolutionRequest
} from '../Model/client';
import { environment } from '../../../environments/environment.prod';
import { AuthService } from '../PAGES/Auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class ClientService {
  private apiUrl = `${environment.apiUrl}/client`;
  private solutionApiUrl = `${environment.apiUrl}/solution`;
  private agenceApiUrl = `${environment.apiUrl}/agence`;
  private villeApiUrl = `${environment.apiUrl}/ville`;
  private repondantApiUrl = `${environment.apiUrl}/repondant`;
  private userApiUrl = `${environment.apiUrl}/user`;
  private clientSolutionApiUrl = `${environment.apiUrl}/clientSolution`;

  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();

  private clientsSubject = new BehaviorSubject<Client[]>([]);
  private paginationSubject = new BehaviorSubject<Page<Client> | null>(null);
  private loadingSubject = new BehaviorSubject<boolean>(false);
  private errorSubject = new BehaviorSubject<string | null>(null);

  clients$ = this.clientsSubject.asObservable();
  pagination$ = this.paginationSubject.asObservable();
  loading$ = this.loadingSubject.asObservable();
  error$ = this.errorSubject.asObservable();
  

  private defaultPagination: PaginationParams = {
    page: 0,
    size: 10,
    sort: 'createdAt',
    direction: 'desc'
  };

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService,
    private authService: AuthService
  ) {}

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
          service: 'client'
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
    console.error('❌ Erreur API ClientService:', error);
    
    const errorInfo = this.extractErrorDetails(error);
    
    console.log('📋 Détails de l\'erreur:', {
      statusCode: errorInfo.statusCode,
      message: errorInfo.message,
      details: errorInfo.details
    });
    
    this.errorSubject.next(errorInfo.message);
    this.loadingSubject.next(false);
    
    return throwError(() => ({
      message: errorInfo.message,
     
    }));
  }

  // ==================== MÉTHODES DE VÉRIFICATION ====================

  isLimitedUser(): boolean {
    const role = this.authService.getUserRole();
    return role === 'SUPPORT';
  }

  canCreateClient(): boolean {
    const role = this.authService.getUserRole();
    return ['CE', 'ADMIN', 'DGAP', 'DSL'].includes(role);
  }

  isAdminUser(): boolean {
    const role = this.authService.getUserRole();
    return role === 'ADMIN' || role === 'DGAP' || role === 'DSL';
  }

  getUserFilialeId(): string {
    const currentUser = this.authService.getCurrentUser();
    return currentUser?.filiale || '';
  }

  getUserFilialeNom(): string {
    const currentUser = this.authService.getCurrentUser();
    return currentUser?.filialeNom || currentUser?.filiale || '';
  }

  canModifyClient(client: Client): boolean {
    const role = this.authService.getUserRole();
    const userFilialeId = this.getUserFilialeId();
    
    console.log('🔍 Service - Vérification permission modification:', {
      role,
      userFilialeId,
      clientFilialeId: client.filiale?.publicId,
      clientNom: client.nom
    });
    
    if (role === 'ADMIN' || role === 'DGAP' || role === 'DSL' || role === 'CE') {
      console.log('✅ Admin autorisé');
      return true;
    }
    
    if (role === 'CE') {
      const canModify = client.filiale?.publicId === userFilialeId;
      console.log(`✅ CE ${canModify ? 'autorisé' : 'non autorisé'} pour ce client`);
      return canModify;
    }
    
    console.log('❌ Rôle non autorisé:', role);
    return false;
  }

  canDeleteClient(client: Client): boolean {
    return this.canModifyClient(client);
  }

  canViewAllClients(): boolean {
    return !this.isLimitedUser();
  }

  isLimitedToOwnFiliale(): boolean {
    return this.isLimitedUser();
  }

  // ==================== CLIENT METHODS ====================

  getAllClientsPaginated(params: PaginationParams): Observable<Page<Client>> {
    this.loadingSubject.next(true);
    this.errorSubject.next(null);

    let httpParams = this.buildParams(params);

    if (this.isLimitedUser()) {
      const userFilialeNom = this.getUserFilialeNom();
      console.log('🔍 Filtrage pour utilisateur limité:', {
        role: this.authService.getUserRole(),
        filialeNom: userFilialeNom
      });
      
      if (userFilialeNom && userFilialeNom.trim() !== '' && userFilialeNom !== 'ALL') {
        return this.loadAndFilterClients(params, userFilialeNom);
      }
    }

    console.log('📡 Paramètres envoyés au backend:', httpParams.toString());
    
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/all`, {
        params: httpParams,
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Réponse du backend:', response.status);
          const responseData = response.body;
          console.log('📊 Structure de la réponse:', {
            code: responseData?.code,
            hasContent: !!responseData?.data?.content,
            contentLength: responseData?.data?.content?.length || 0
          });
          
          let data: Page<Client>;
          
          if (responseData?.code === 200 && responseData.data?.content) {
            data = responseData.data;
            console.log(`📋 ${data.content?.length || 0} clients trouvés`);
          } else {
            data = this.createEmptyPage(params);
            console.log('⚠️ Structure de réponse invalide');
          }
          
          this.clientsSubject.next(data.content);
          this.paginationSubject.next(data);
          this.loadingSubject.next(false);
        }),
        map(response => {
          const responseData = response.body;
          if (responseData?.code === 200 && responseData.data?.content) {
            return responseData.data;
          }
          return this.createEmptyPage(params);
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  private loadAndFilterClients(params: PaginationParams, filialeNom: string): Observable<Page<Client>> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          let allClients: Client[] = [];
          
          if (responseData?.code === 200) {
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              allClients = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              allClients = responseData.data;
            }
          }
          
          const filteredClients = allClients.filter(client => 
            client.filiale?.nom === filialeNom
          );
          
          const pageData = this.createPageFromArray(filteredClients, params);
          
          this.clientsSubject.next(pageData.content);
          this.paginationSubject.next(pageData);
          this.loadingSubject.next(false);
          
          return pageData;
        }),
        catchError((error) => {
          this.loadingSubject.next(false);
          return this.handleError(error);
        })
      )
    );
  }

  getAllClients(): Observable<Client[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let clients: Client[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              clients = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              clients = responseData.data;
            } else if (Array.isArray(responseData)) {
              clients = responseData;
            }
            
            if (this.isLimitedUser()) {
              const userFilialeNom = this.getUserFilialeNom();
              if (userFilialeNom && userFilialeNom !== 'ALL') {
                clients = clients.filter(client => 
                  client.filiale?.nom === userFilialeNom
                );
              } else {
                clients = [];
              }
            }
            
            return clients;
          }
          
          return [];
        }),
        catchError(() => of([]))
      )
    );
  }

  getClientsByFiliale(filialeNom: string): Observable<Client[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/all/${filialeNom}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              return responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              return responseData.data;
            }
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  searchClientsPaginated(searchTerm: string, params: PaginationParams): Observable<Page<Client>> {
    this.loadingSubject.next(true);
    this.errorSubject.next(null);

    let httpParams = new HttpParams()
      .set('page', params.page.toString())
      .set('size', params.size.toString())
      .set('q', searchTerm);

    if (this.isLimitedUser()) {
      const userFilialeNom = this.getUserFilialeNom();
      if (userFilialeNom) {
        httpParams = httpParams.set('filialeNom', userFilialeNom);
      }
    }

    if (params.sort) {
      const sortDirection = params.direction || 'desc';
      httpParams = httpParams.set('sort', `${params.sort},${sortDirection}`);
    }

    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/search`, {
        params: httpParams,
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          const responseData = response.body;
          let data: Page<Client>;
          
          if (responseData?.code === 200 && responseData.data?.content) {
            data = responseData.data;
          } else if (responseData?.content) {
            data = responseData;
          } else {
            data = this.createEmptyPage(params);
          }
          
          this.clientsSubject.next(data.content);
          this.paginationSubject.next(data);
          this.loadingSubject.next(false);
        }),
        map(response => {
          const responseData = response.body;
          if (responseData?.code === 200 && responseData.data?.content) {
            return responseData.data;
          } else if (responseData?.content) {
            return responseData;
          }
          return this.createEmptyPage(params);
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getClient(publicId: string): Observable<Client> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/get/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          if (responseData?.code === 200 && responseData.data) {
            const client = responseData.data;
            
            if (this.isLimitedUser()) {
              const userFilialeId = this.getUserFilialeId();
              if (userFilialeId && client.filiale?.publicId !== userFilialeId) {
                throw new Error('Accès refusé : client ne fait pas partie de votre filiale');
              }
            }
            
            return client;
          }
          throw new Error('Client non trouvé');
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  getClientDetails(publicId: string): Observable<ClientDetails> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/getClientWithHisSolutions/${publicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          if (responseData?.code === 200 && responseData.data) {
            const client = responseData.data.client || responseData.data;
            
            if (this.isLimitedUser()) {
              const userFilialeId = this.getUserFilialeId();
              if (userFilialeId && client.filiale?.publicId !== userFilialeId) {
                throw new Error('Accès refusé : client ne fait pas partie de votre filiale');
              }
            }
            
            const clientWithDefaults = {
              ...client,
              status: client.status || 'DISPONIBLE',
              actif: client.actif !== false
            };
            
            let intervenants: UserIntervenant[] = [];
            if (clientWithDefaults.userIntervenants) {
              try {
                if (clientWithDefaults.userIntervenants.startsWith('[')) {
                  intervenants = JSON.parse(clientWithDefaults.userIntervenants);
                } else if (clientWithDefaults.userIntervenants.includes(',')) {
                  const userIds = clientWithDefaults.userIntervenants.split(',');
                  intervenants = userIds.map((id: any) => ({
                    publicId: id,
                    fullName: `Utilisateur ${id}`
                  } as UserIntervenant));
                }
              } catch (error) {
                console.error('Erreur parsing userIntervenants:', error);
              }
            }
            
            const clientDetails: ClientDetails = {
              client: clientWithDefaults,
              agences: client.agences || [],
              clientSolutions: client.clientSolutions || [],
              solutions: [],
              repondants: client.repondants || [],
              intervenants: intervenants
            };
            
            return clientDetails;
          }
          
          throw new Error('Détails client non disponibles');
        }),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createClient(clientData: any): Observable<any> {
    console.log('📝 Tentative création client:', clientData);
    
    const role = this.authService.getUserRole();
    
    if (role === 'CE') {
      const userFilialeId = this.getUserFilialeId();
      const userFilialeNom = this.getUserFilialeNom();
      
      console.log('👤 CE détecté, filiale:', { userFilialeId, userFilialeNom });
      
      if (!clientData.filiale?.publicId) {
        clientData.filiale = {
          publicId: userFilialeId,
          nom: userFilialeNom
        };
        console.log('🏢 Filiale forcée pour CE:', clientData.filiale);
      }
    }
    
    if (role === 'SUPPORT') {
      console.warn('❌ SUPPORT ne peut pas créer de client');
      return throwError(() => ({
        message: 'Vous n\'avez pas la permission de créer un client',
        status: 403
      }));
    }
    
    const formattedData = {
      nom: clientData.nom || '',
      telephone: clientData.telephone || '',
      email: clientData.email || '',
      filiale: clientData.filiale,
      centralise: clientData.centralise || false,
      nbreAgence: clientData.nbreAgence || 0,
      status: clientData.status || 'DISPONIBLE',
      actif: clientData.actif !== false,
      userIntervenants: clientData.userIntervenants || ''
    };
    
    console.log('📤 Données envoyées:', formattedData);
    
    return this.authenticatedRequest(() =>
      this.http.post<any>(`${this.apiUrl}/save`, formattedData, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        tap(response => {
          console.log('✅ Réponse création:', response);
          this.getAllClientsPaginated(this.defaultPagination).subscribe();
        }),
        map(response => response.body),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateClient(publicId: string, clientData: any): Observable<any> {
    console.log('✏️ Tentative modification client:', publicId, clientData);
    
    return this.getClient(publicId).pipe(
      switchMap((client: Client) => {
        console.log('🔍 Client à modifier:', client);
        
        if (!this.canModifyClient(client)) {
          console.warn('❌ Permission refusée pour modification');
          return throwError(() => ({
            message: 'Vous n\'avez pas la permission de modifier ce client',
            status: 403
          }));
        }
        
        const role = this.authService.getUserRole();
        if (role === 'CE') {
          const userFilialeId = this.getUserFilialeId();
          const userFilialeNom = this.getUserFilialeNom();
          
          clientData.filiale = {
            publicId: userFilialeId,
            nom: userFilialeNom
          };
          console.log('🏢 Filiale forcée pour CE lors de la modification:', clientData.filiale);
        }
        
        const formattedData: any = {
          nom: clientData.nom,
          telephone: clientData.telephone,
          email: clientData.email,
          filiale: clientData.filialePublicId,
          centralise: clientData.centralise || false,
          nbreAgence: Number(clientData.nbreAgence) || 0,
          status: clientData.status || 'DISPONIBLE',
          actif: clientData.actif !== false
        };
        
        if (clientData.userIntervenants) {
          if (Array.isArray(clientData.userIntervenants)) {
            formattedData.userIntervenants = JSON.stringify(clientData.userIntervenants);
          } else if (typeof clientData.userIntervenants === 'string') {
            formattedData.userIntervenants = clientData.userIntervenants;
          } else {
            formattedData.userIntervenants = String(clientData.userIntervenants);
          }
        } else {
          formattedData.userIntervenants = '';
        }
        
        console.log('📤 Données de modification (formatées correctement):', formattedData);
        
        return this.authenticatedRequest(() =>
          this.http.put<any>(`${this.apiUrl}/updateClientOnly/${publicId}`, formattedData, {
            headers: this.getHeaders(),
            observe: 'response'
          }).pipe(
            tap(response => {
              console.log('✅ Réponse modification:', response);
              this.getAllClientsPaginated(this.defaultPagination).subscribe();
            }),
            map(response => response.body),
            catchError(this.handleError.bind(this))
          )
        );
      }),
      catchError(this.handleError.bind(this))
    );
  }

  deleteClient(publicId: string): Observable<any> {
    console.log('🗑️ Tentative suppression client:', publicId);
    
    return this.getClient(publicId).pipe(
      switchMap((client: Client) => {
        console.log('🔍 Client à supprimer:', client);
        
        if (!this.canDeleteClient(client)) {
          console.warn('❌ Permission refusée pour suppression');
          return throwError(() => ({
            message: 'Vous n\'avez pas la permission de supprimer ce client',
            status: 403
          }));
        }
        
        console.log('✅ Permission accordée pour suppression');
        
        return this.authenticatedRequest(() =>
          this.http.get<any>(`${this.apiUrl}/delete/${publicId}`, {
            headers: this.getHeaders(),
            observe: 'response'
          }).pipe(
            tap(response => {
              console.log('✅ Réponse suppression:', response);
              this.getAllClientsPaginated(this.defaultPagination).subscribe();
            }),
            map(response => response.body),
            catchError(this.handleError.bind(this))
          )
        );
      }),
      catchError(this.handleError.bind(this))
    );
  }

  // ==================== SUPPORT USERS METHODS ====================

  getAllSupportUsers(): Observable<UserIntervenant[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/allRealSupportUsers`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let users: any[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              users = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              users = responseData.data;
            } else if (Array.isArray(responseData)) {
              users = responseData;
            } else {
              console.warn('⚠️ Structure de réponse inattendue:', responseData);
              return [];
            }
            
            console.log('📋 Utilisateurs bruts récupérés:', users.length, users);
            
            const allowedRoles = ['SUPPORT', 'CE', 'DSL', 'DGAP'];
            
            let filteredUsers = users.filter((user: any) => 
              allowedRoles.includes(user.roles)
            );
            
            console.log('✅ Utilisateurs filtrés par rôle:', filteredUsers.length);
            
            return filteredUsers.map((user: any) => {
              let fullName = user.fullName || user.nom || user.username || 'Utilisateur sans nom';
              
              if (user.nom && user.prenom) {
                fullName = `${user.nom} ${user.prenom}`.trim();
              } else if (user.nom) {
                fullName = user.nom;
              }
              
              return {
                id: user.id,
                publicId: user.publicId || user.id?.toString(),
                fullName: fullName,
                username: user.username,
                email: user.email || '',
                role: user.roles || 'NON_DEFINI',
                enable: user.enable !== false,
                filiale: user.filiale,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt
              } as UserIntervenant;
            });
          }
          
          console.warn('⚠️ Code de réponse non 200:', responseData?.code);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur API allSupportUsers:', error);
          return of([]);
        })
      )
    );
  }

  getIntervenantsByClient(clientPublicId: string): Observable<UserIntervenant[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.apiUrl}/allIntervenantByClient/${clientPublicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let intervenantNoms: string[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              intervenantNoms = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              intervenantNoms = responseData.data;
            }
            
            console.log('👥 Noms reçus du backend:', intervenantNoms);
            
            return intervenantNoms.map((nom: string): UserIntervenant => ({
              publicId: `intervenant-${nom}`,
              fullName: nom,
              username: nom,
              email: '',
              role: 'SUPPORT',
              enable: true,
            }));
          }
          
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur chargement intervenants:', error);
          return of([]);
        })
      )
    );
  }

  saveIntervenantsToClient(clientPublicId: string, intervenantFullNames: string[]): Observable<ApiResponse<any>> {
    const validFullNames = intervenantFullNames.filter(name => name && name.trim().length > 0);
    
    if (validFullNames.length === 0) {
      return of({
        code: 400,
        description: 'Aucun intervenant valide sélectionné',
        data: null
      } as ApiResponse<any>);
    }
    
    const addIntervenantDTO = {
      userIntervenants: validFullNames
    };
    
    console.log('📤 Envoi du DTO avec tableau:', addIntervenantDTO);
    
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<any>>(
        `${this.apiUrl}/saveIntervenantToClent/${clientPublicId}`,
        addIntervenantDTO,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Succès enregistrement intervenants');
          return response.body as ApiResponse<any>;
        }),
        catchError((error) => {
          console.error('❌ Erreur saveIntervenantsToClient:', error);
          return of({
            code: error.status || 500,
            description: error.error?.description || 'Erreur lors de l\'ajout des intervenants',
            data: null
          } as ApiResponse<any>);
        })
      )
    );
  }

  private trySaveWithFormat(clientPublicId: string, ids: string[], format: 'array' | 'string'): Observable<ApiResponse<any>> {
    let data: any;
    
    if (format === 'array') {
      data = { userIntervenants: ids };
    } else {
      data = { userIntervenants: ids.join(',') };
    }
    
    console.log(`📤 Essai avec format ${format}:`, data);
    
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<any>>(
        `${this.apiUrl}/saveIntervenantToClent/${clientPublicId}`,
        data,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log(`✅ Succès avec format ${format}`);
          return response.body as ApiResponse<any>;
        }),
        catchError((error) => {
          console.error(`❌ Erreur avec format ${format}:`, error);
          
          if (format === 'array') {
            return this.trySaveWithFormat(clientPublicId, ids, 'string');
          }
          
          return of({
            code: error.status || 500,
            description: error.error?.description || 'Erreur lors de l\'ajout des intervenants',
            data: null
          } as ApiResponse<any>);
        })
      )
    );
  }

  deleteIntervenantFromClient(clientPublicId: string, intervenantPublicId: string): Observable<ApiResponse<any>> {
    if (!intervenantPublicId || !clientPublicId) {
      console.warn('⚠️ ID client ou ID intervenant manquant');
      return of({
        code: 400,
        description: 'ID client ou ID intervenant manquant',
        data: null
      } as ApiResponse<any>);
    }
    
    const addIntervenantDTO = {
      userIntervenants: [intervenantPublicId]
    };
    
    console.log('📤 Envoi DELETE avec BODY:', addIntervenantDTO);
    
    return this.authenticatedRequest(() =>
      this.http.delete<ApiResponse<any>>(
        `${this.apiUrl}/deleteIntervenantToClent/${clientPublicId}`,
        { 
          headers: this.getHeaders(),
          body: addIntervenantDTO,
          observe: 'response'
        }
      ).pipe(
        map(response => {
          console.log('✅ Réponse deleteIntervenant:', response.body);
          return response.body as ApiResponse<any>;
        }),
        catchError((error) => {
          console.error('❌ Erreur deleteIntervenant:', error);
          return of({
            code: error.status || 500,
            description: error.error?.description || 'Erreur lors de la suppression de l\'intervenant',
            data: null
          } as ApiResponse<any>);
        })
      )
    );
  }

  // ==================== AGENCE METHODS ====================

  getAgencesByClient(clientPublicId: string): Observable<Agence[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.agenceApiUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let allAgences: Agence[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              allAgences = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              allAgences = responseData.data;
            }
            
            let clientAgences = allAgences.filter(agence => 
              agence.client?.publicId === clientPublicId
            );
            
            if (this.isLimitedUser()) {
              const userFilialeId = this.getUserFilialeId();
              if (userFilialeId) {
                clientAgences = clientAgences.filter(agence => 
                  agence.client?.filiale?.publicId === userFilialeId
                );
              }
            }
            
            return clientAgences;
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  getAgencesByClientWithoutPagination(clientPublicId: string): Observable<Agence[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.agenceApiUrl}/allAgenceParClientWithoutPagination/${clientPublicId}`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let agences: Agence[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              agences = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              agences = responseData.data;
            } else if (Array.isArray(responseData)) {
              agences = responseData;
            }
            
            console.log(`📋 ${agences.length} agences récupérées pour le client ${clientPublicId}`);
            
            if (this.isLimitedUser()) {
              const userFilialeId = this.getUserFilialeId();
              if (userFilialeId) {
                const filteredAgences = agences.filter(agence => 
                  agence.client?.filiale?.publicId === userFilialeId
                );
                console.log(`🔍 Filtrage par filiale: ${filteredAgences.length} agences restantes`);
                return filteredAgences;
              }
            }
            
            return agences;
          }
          
          console.warn('⚠️ Structure de réponse inattendue pour les agences:', responseData);
          return [];
        }),
        catchError((error) => {
          console.error('❌ Erreur lors de la récupération des agences:', error);
          return of([]);
        })
      )
    );
  }

  getAgencePrincipaleByClient(clientPublicId: string): Observable<Agence | null> {
    return this.getAgencesByClientWithoutPagination(clientPublicId).pipe(
      map(agences => {
        const agencePrincipale = agences.find(agence => agence.siege === true);
        if (agencePrincipale) {
          console.log(`🏢 Agence principale trouvée: ${agencePrincipale.nom}`);
        } else {
          console.log('ℹ️ Aucune agence principale trouvée pour ce client');
        }
        return agencePrincipale || null;
      })
    );
  }

  createAgence(agenceData: AgenceRequest): Observable<ApiResponse<Agence>> {
    const formattedData = {
      nom: agenceData.nom?.trim(),
      telephone: agenceData.telephone?.trim(),
      email: agenceData.email?.trim(),
      siege: agenceData.siege || false,
      nbreAgence: agenceData.nbreAgence || 0,
      ville: agenceData.villePublicId,
      dateCreationAgence: agenceData.dateCreationAgence,
      client: {
        publicId: agenceData.clientPublicId
      }
    };
    
    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Agence>>(
        `${this.agenceApiUrl}/save`,
        formattedData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Agence>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateAgence(publicId: string, agenceData: AgenceRequest): Observable<ApiResponse<Agence>> {
    const formattedData = {
      nom: agenceData.nom?.trim(),
      telephone: agenceData.telephone?.trim(),
      email: agenceData.email?.trim(),
      siege: agenceData.siege || false,
      nbreAgence: agenceData.nbreAgence || 0,
      ville: agenceData.villePublicId,
      dateCreationAgence: agenceData.dateCreationAgence,
      client: {
        publicId: agenceData.clientPublicId
      }
    };
    
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Agence>>(
        `${this.agenceApiUrl}/update/${publicId}`,
        formattedData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Agence>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deleteAgence(publicId: string): Observable<ApiResponse<void>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<void>>(
        `${this.agenceApiUrl}/delete/${publicId}`,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== SOLUTION METHODS ====================

  getAllSolutions(): Observable<Solution[]> {
    return this.authenticatedRequest(() => 
      this.http.get<any>(`${this.solutionApiUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              return responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              return responseData.data;
            }
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  // ==================== CLIENT SOLUTION METHODS ====================

  getAllClientSolutions(): Observable<ClientSolution[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.clientSolutionApiUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              return responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              return responseData.data;
            }
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  getClientSolutionsByClient(clientPublicId: string): Observable<ClientSolution[]> {
    return this.authenticatedRequest(() =>
      this.getAllClientSolutions().pipe(
        map(allClientSolutions => {
          return allClientSolutions.filter(clientSolution => 
            clientSolution.client?.publicId === clientPublicId
          );
        })
      )
    );
  }

  createClientSolution(clientSolutionData: ClientSolutionRequest): Observable<ApiResponse<ClientSolution>> {
    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<ClientSolution>>(
        `${this.clientSolutionApiUrl}/save`,
        clientSolutionData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
      }
      ).pipe(
        map(response => response.body as ApiResponse<ClientSolution>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateClientSolution(publicId: string, clientSolutionData: ClientSolutionRequest): Observable<ApiResponse<ClientSolution>> {
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<ClientSolution>>(
        `${this.clientSolutionApiUrl}/update/${publicId}`,
        clientSolutionData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<ClientSolution>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deleteClientSolution(publicId: string): Observable<ApiResponse<void>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<void>>(
        `${this.clientSolutionApiUrl}/delete/${publicId}`,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== REPONDANT METHODS ====================

  getRepondantsByClientAndFiliale(clientPublicId: string, filialeId: string): Observable<Repondant[]> {
    return this.getRepondantsByClient(clientPublicId).pipe(
      map(repondants => {
        return repondants;
      })
    );
  }

  getAllRepondants(): Observable<Repondant[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.repondantApiUrl}/allWithoutPagination`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            let repondants: Repondant[] = [];
            
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              repondants = responseData.data.content;
            } else if (Array.isArray(responseData.data)) {
              repondants = responseData.data;
            }
            
            return repondants;
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  getRepondantsByClient(clientPublicId: string): Observable<Repondant[]> {
    return this.authenticatedRequest(() =>
      this.getAllRepondants().pipe(
        map(allRepondants => {
          return allRepondants.filter(repondant => 
            repondant.client?.publicId === clientPublicId
          );
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  getRepondant(publicId: string): Observable<ApiResponse<Repondant>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<Repondant>>(
        `${this.repondantApiUrl}/get/${publicId}`,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Repondant>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  createRepondant(repondantData: any): Observable<ApiResponse<Repondant>> {
    return this.authenticatedRequest(() =>
      this.http.post<ApiResponse<Repondant>>(
        `${this.repondantApiUrl}/save`,
        repondantData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Repondant>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  updateRepondant(publicId: string, repondantData: any): Observable<ApiResponse<Repondant>> {
    return this.authenticatedRequest(() =>
      this.http.put<ApiResponse<Repondant>>(
        `${this.repondantApiUrl}/update/${publicId}`,
        repondantData,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<Repondant>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  deleteRepondant(publicId: string): Observable<ApiResponse<void>> {
    return this.authenticatedRequest(() =>
      this.http.get<ApiResponse<void>>(
        `${this.repondantApiUrl}/delete/${publicId}`,
        { 
          headers: this.getHeaders(),
          observe: 'response'
        }
      ).pipe(
        map(response => response.body as ApiResponse<void>),
        catchError(this.handleError.bind(this))
      )
    );
  }

  // ==================== VILLE METHODS ====================

  getAllVilles(): Observable<Ville[]> {
    return this.authenticatedRequest(() =>
      this.http.get<any>(`${this.villeApiUrl}/all`, {
        headers: this.getHeaders(),
        observe: 'response'
      }).pipe(
        map(response => {
          const responseData = response.body;
          
          if (responseData?.code === 200) {
            if (responseData.data?.content && Array.isArray(responseData.data.content)) {
              return responseData.data.content.map((ville: any) => ({
                id: ville.id,
                publicId: ville.publicId,
                libelle: ville.libelle,
                pays: ville.pays
              }));
            } else if (Array.isArray(responseData.data)) {
              return responseData.data.map((ville: any) => ({
                id: ville.id,
                publicId: ville.publicId,
                libelle: ville.libelle,
                pays: ville.pays
              }));
            }
          }
          
          return [];
        }),
        catchError(() => {
          return of([]);
        })
      )
    );
  }

  // ==================== UTILITY METHODS ====================

  private buildParams(params: PaginationParams): HttpParams {
    let httpParams = new HttpParams()
      .set('page', params.page.toString())
      .set('size', params.size.toString());

    if (params.sort) {
      const sortDirection = params.direction || 'desc';
      httpParams = httpParams.set('sort', `${params.sort},${sortDirection}`);
    }

    return httpParams;
  }

  private createPageFromArray<T>(data: T[], params: PaginationParams): Page<T> {
    const startIndex = params.page * params.size;
    const endIndex = Math.min(startIndex + params.size, data.length);
    const content = data.slice(startIndex, endIndex);
    
    return {
      content: content,
      totalElements: data.length,
      totalPages: Math.max(1, Math.ceil(data.length / params.size)),
      number: params.page,
      size: params.size,
      first: params.page === 0,
      last: params.page >= Math.max(0, Math.ceil(data.length / params.size) - 1),
      empty: data.length === 0,
      numberOfElements: content.length,
      pageable: {
        pageNumber: params.page,
        pageSize: params.size,
        sort: {
          empty: !params.sort,
          sorted: !!params.sort,
          unsorted: !params.sort
        },
        offset: params.page * params.size,
        paged: true,
        unpaged: false
      },
      sort: {
        empty: !params.sort,
        sorted: !!params.sort,
        unsorted: !params.sort
      }
    };
  }

  private createEmptyPage<T>(params: PaginationParams): Page<T> {
    return {
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: params.page,
      size: params.size,
      first: true,
      last: true,
      empty: true,
      numberOfElements: 0,
      pageable: {
        pageNumber: params.page,
        pageSize: params.size,
        sort: { empty: true, sorted: false, unsorted: true },
        offset: params.page * params.size,
        paged: true,
        unpaged: false
      },
      sort: { empty: true, sorted: false, unsorted: true }
    };
  }

  resetSubjects(): void {
    this.clientsSubject.next([]);
    this.paginationSubject.next(null);
    this.loadingSubject.next(false);
    this.errorSubject.next(null);
  }

  getCurrentData(): Page<Client> | null {
    return this.paginationSubject.value;
  }

  hasData(): boolean {
    const data = this.paginationSubject.value;
    return !!(data?.content && data.content.length > 0);
  }

  getClientsBasedOnRole(): Observable<Client[]> {
    if (this.canViewAllClients()) {
      return this.getAllClients();
    } else if (this.isLimitedToOwnFiliale()) {
      const userFilialeId = this.getUserFilialeId();
      if (userFilialeId) {
        return this.getAllClients().pipe(
          map(clients => clients.filter(client => 
            client.filiale?.publicId === userFilialeId
          ))
        );
      } else {
        return of([]);
      }
    }
    return of([]);
  }

  getClientsPaginatedBasedOnRole(params: PaginationParams): Observable<Page<Client>> {
    return this.getAllClientsPaginated(params);
  }
}