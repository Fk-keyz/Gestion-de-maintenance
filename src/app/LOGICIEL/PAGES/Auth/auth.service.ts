import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError, of } from 'rxjs';
import { catchError, tap, finalize, map, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { TokenService } from './token.service';

import {
  User,
  LoginDTO,
  AuthenticationResponse,
  UserRoleResponse,
  UserDTO,
  PasswordDTO,
  RoleDTO,
  HistoryResponse,
  UserRole,
  ROLE_PERMISSIONS,
  ProfilUserDTO
} from '../../Model/user';
import { ProfileData, UpdateProfileRequest, ProfileResponse, ChangePasswordRequest } from '../../Model/profile';
import { environment } from '../../../../environments/environment.prod';

// ========== INTERFACES POUR SIGNUP ==========
export interface SignUpRequest {
  publicId?: string;
  nom: string;
  username: string;
  password: string;
  confirmPassword?: string;
  filiale?: string;
  email?: string;
  observation?: string;
  roles: string;
  enable?: boolean;
  premiereConnexion?: boolean;
}

export interface BackendUserDTO {
  fullName?: string;
  username: string;
  password?: string;
  roles: string;
  enable?: boolean;
  filiale?: string;
  email?: string;
  observation?: string;
  publicId?: string;
  premiereConnexion?: boolean;
}

export interface SignUpResponse {
  success: boolean;
  message: string;
  user?: any;
}

export interface ValidationError {
  field: string;
  message: string;
}

// ========== INTERFACE FILIALE ==========
export interface Filiale {
  id?: number;
  publicId: string;
  nom: string;
  code: string;
  adresse?: string;
  ville?: string;
  pays?: string;
  telephone?: string;
  email?: string;
  createdAt?: Date;
  lastModifiedAt?: Date;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();
  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();
  private loadingSubject = new BehaviorSubject<boolean>(false);
  public loading$ = this.loadingSubject.asObservable();
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  public authError$ = this.authErrorSubject.asObservable();

  private API_URL = environment.apiUrl;

  // Cache pour les filiales
  private filialesCache: Filiale[] = [];
  private filialesLoaded = false;
  verifyPassword: any;
  isSUPPORT: any;
  testUserEndpoint: any;
  editingUser: any;

  constructor(
    private http: HttpClient,
    public tokenService: TokenService,
    private router: Router
  ) {
    console.log('🚀 AuthService initialisé avec URL:', this.API_URL);
    this.initializeFromStorage();
  }

  // ========== MÉTHODES D'AUTHENTIFICATION ==========

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();

    if (!token) {
      console.warn('⚠️ Pas de token disponible pour les headers');
      return new HttpHeaders({
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      });
    }

    const tokenTest = this.tokenService.testCurrentToken();
    console.log('🔍 État du token:', tokenTest.status);

    if (tokenTest.status !== 'VALID') {
      console.error('❌ Token invalide:', tokenTest);
      this.handleInvalidToken();
    }

    return new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`
    });
  }

  private handleInvalidToken(): void {
    console.error('❌ Token invalide détecté, déconnexion...');
    setTimeout(() => {
      this.logout();
      this.router.navigate(['/login']);
    }, 1000);
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API:', error);

    let errorMessage = 'Une erreur est survenue';

    if (error.error instanceof ErrorEvent) {
      errorMessage = `Erreur client: ${error.error.message}`;
    } else {
      const backendError = error.error;

      if (backendError?.message) {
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
          if (errorMessage.includes('expired') || errorMessage.includes('invalid')) {
            console.error('🔄 Token expiré/invalide, déconnexion...');
            this.handleInvalidToken();
          }
          errorMessage = 'Session expirée ou non authentifié';
          break;
        case 403:
          errorMessage = 'Accès refusé - Vous n\'avez pas les permissions nécessaires';
          break;
        case 404:
          errorMessage = 'Ressource non trouvée';
          break;
        case 409:
          errorMessage = 'Cette ressource existe déjà';
          break;
        case 500:
          errorMessage = 'Erreur interne du serveur';
          break;
      }
    }

    this.loadingSubject.next(false);

    return throwError(() => ({
      message: errorMessage,
      originalError: error,
      status: error.status
    }));
  }

  // ========== MÉTHODES DE PERMISSIONS ET RÔLES ==========

  hasRole(requiredRole: string): boolean {
    const userRole = this.getUserRole();
    return userRole === requiredRole.toUpperCase();
  }

  hasAnyRole(roles: string[]): boolean {
    const userRole = this.getUserRole();
    return roles.map(r => r.toUpperCase()).includes(userRole);
  }

  hasPermission(permission: string): boolean {
    const userRole = this.getUserRoleEnum();
    const userPermissions = ROLE_PERMISSIONS[userRole] || [];
    return userPermissions.includes(permission);
  }

  hasPermissions(permissions: string[]): boolean {
    return permissions.every(permission => this.hasPermission(permission));
  }

  canAccessMenu(menu: string): boolean {
    const menuPermissions: { [key: string]: string[] } = {
      'dashboard': ['view_dashboard'],
      'filiales': ['manage_filiales'],
      'sfd': ['manage_sfd'],
      'agences': ['manage_agences'],
      'planning': ['manage_prestations'],
      'parametrage': ['manage_parameters'],
      'rapports': ['view_reports'],
      'realisations': ['view_realisations'],
      'roles-securite': ['manage_users'],
      'profile': ['manage_profile'],
      'solution': ['manage_solutions'],
      'ville': ['manage_villes'],
      'pays': ['manage_pays'],
      'type': ['manage_types'],
      'urgence': ['manage_urgences'],
      'adurgence': ['manage_adurgences'],
      'categories': ['manage_categories'],
      'acteurs': ['manage_acteurs'],
      'statuts': ['manage_statuts'],
      'typeRapports': ['manage_typeRapports'],
      'roles': ['manage_roles'],
      'mails': ['manage_mails'],
      'annulers': ['view_annulers'],
      'Utilisateurs':['manage_users'],




    };

    const requiredPermissions = menuPermissions[menu] || [];
    return this.hasPermissions(requiredPermissions);
  }

  canValidatePrestations(): boolean {
    return this.hasAnyRole(['ADMIN', 'DGAP', 'DSL']);
  }

  isCE(): boolean {
    return this.hasRole('CE');
  }

  isDGAP(): boolean {
    return this.hasRole('DGAP');
  }

  isDSL(): boolean {
    return this.hasRole('DSL');
  }

  isSupport(): boolean {
    return this.hasRole('SUPPORT');
  }

  isUserEnabled(): boolean {
    const user = this.getCurrentUser();
    return user?.enable !== false;
  }

  shouldFilterByFiliale(): boolean {
    return this.hasAnyRole(['CE', 'SUPPORT']);
  }

  canManageUsers(): boolean {
    return this.isAdmin();
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  // ========== MÉTHODE SIGNUP ==========
signUp(userData: SignUpRequest): Observable<any> {
  this.setLoading(true);

  console.log('📤 Envoi création utilisateur:', {
    ...userData,
    password: '********'
  });

  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut créer des utilisateurs',
      status: 403
    }));
  }

  // CORRECTION: Utiliser le même format UserDTO pour la création
  const backendData: any = {
    fullName: userData.nom ? String(userData.nom).trim() : '',
    username: userData.username ? String(userData.username).trim() : '',
    roles: userData.roles ? String(userData.roles).toUpperCase().replace('ROLE_', '') : 'USER',
    enable: userData.enable !== undefined ? userData.enable : true
  };

  if (userData.password && userData.password.trim()) {
    backendData.password = userData.password;
  }

  if (userData.filiale && userData.filiale.trim()) {
    backendData.filiale = String(userData.filiale).trim();
  }

  if (userData.email && userData.email.trim()) {
    backendData.email = String(userData.email).trim();
  }

  // Note: l'observation n'est pas incluse car elle n'est pas dans le UserDTO de l'API

  return this.http.post<any>(`${this.API_URL}/usersOther`, backendData, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse création utilisateur:', response.body);
      return response.body;
    }),
    catchError(this.handleError),
    finalize(() => this.setLoading(false))
  );
}


  // ========== MÉTHODE UPDATE USER ==========
updateUser(userData: SignUpRequest, id: string): Observable<any> {
  this.setLoading(true);

  console.log('📤 Mise à jour utilisateur ID:', id, 'Données:', {
    ...userData,
    password: userData.password ? '********' : 'Non modifié'
  });

  const currentUser = this.getCurrentUser();

  const isSelfUpdate = id === currentUser?.publicId;

  if (!this.canManageUsers() && !isSelfUpdate) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Vous ne pouvez modifier que votre propre profil',
      status: 403
    }));
  }

  // CORRECTION: Format exact attendu par l'API
  const backendData: any = {
    id: this.editingUser?.id || 0,  // L'ID numérique est REQUIS
    fullName: userData.nom || '',
    username: userData.username || '',
    enable: userData.enable !== undefined ? userData.enable : true,
    premiereConnexion: userData.premiereConnexion || false,
    filiale: userData.filiale || '',
    roles: userData.roles || 'USER',
    publicId: id  // L'UUID fourni dans l'URL
  };

  // Gestion de l'email (peut être null)
  if (userData.email && userData.email.trim() !== '') {
    backendData.email = userData.email.trim();
  } else {
    backendData.email = null; // Ou une chaîne vide selon ce que l'API accepte
  }

  // Ajouter le mot de passe seulement s'il est fourni
  if (userData.password && userData.password.trim() !== '') {
    backendData.password = userData.password;
    console.log('🔐 Mot de passe inclus dans la mise à jour');
  }

  console.log('📤 Données envoyées au backend (format complet):', JSON.stringify(backendData, null, 2));
  console.log('📤 URL:', `${this.API_URL}/users/${id}`);

  return this.http.put<any>(`${this.API_URL}/users/${id}`, backendData, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse mise à jour utilisateur:', response);
      
      if (isSelfUpdate && currentUser) {
        const updatedUser = {
          ...currentUser,
          id: backendData.id,
          publicId: backendData.publicId,
          nom: backendData.fullName,
          fullName: backendData.fullName,
          username: backendData.username,
          email: backendData.email,
          filiale: backendData.filiale,
          enable: backendData.enable,
          roles: backendData.roles,
          premiereConnexion: backendData.premiereConnexion
        };
        console.log('🔄 Mise à jour de l\'utilisateur courant:', updatedUser);
        this.tokenService.saveUser(updatedUser);
        this.currentUserSubject.next(updatedUser);
      }

      return response.body || { success: true };
    }),
    catchError((error: any) => {
      console.error('❌ Erreur détaillée lors de la mise à jour:');
      console.error('❌ Statut:', error.status);
      console.error('❌ Message:', error.message);
      console.error('❌ Error:', error.error);

      let errorMessage = 'Erreur lors de la mise à jour';
      let statusCode = 500;

      if (error.error) {
        if (typeof error.error === 'string') {
          errorMessage = error.error;
        } else if (error.error.message) {
          errorMessage = error.error.message;
        } else if (error.error.error) {
          errorMessage = error.error.error;
        }

        if (error.error.statusCode) {
          statusCode = error.error.statusCode;
        }
      } else if (error.status) {
        statusCode = error.status;
        switch (error.status) {
          case 400:
            errorMessage = 'Données invalides';
            break;
          case 401:
            errorMessage = 'Non authentifié';
            break;
          case 403:
            errorMessage = 'Accès refusé';
            break;
          case 404:
            errorMessage = 'Utilisateur non trouvé';
            break;
          case 500:
            errorMessage = 'Erreur serveur';
            break;
        }
      }

      return throwError(() => ({
        message: errorMessage,
        status: statusCode,
        details: error.error?.details || error.error,
        originalError: error
      }));
    }),
    finalize(() => {
      console.log('🔚 Finalisation - Loading false');
      this.setLoading(false);
    })
  );
}
  // Méthode utilitaire pour trouver un utilisateur par ID numérique
  private findUserById(id: number): any {
    // Implémentez cette méthode selon votre structure de données
    // Par exemple, si vous avez une liste d'utilisateurs :
    // return this.usersList.find(user => user.id === id);

    // Ou si vous devez faire un appel API :
    // return this.http.get(`${this.API_URL}/users/${id}`);

    return null; // À implémenter
  }


  // ========== MÉTHODE DELETE USER ==========
 desableUser(id: string): Observable<any> {
  this.setLoading(true);

  console.log('🗑️ Suppression utilisateur ID:', id);

  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut supprimer des utilisateurs',
      status: 403
    }));
  }

  // CORRECTION : S'assurer que l'ID est correctement formaté
  const endpoint = id.includes('-') ? 
    `${this.API_URL}/users/${id}` : 
    `${this.API_URL}/users/${id}`;

  return this.http.delete<any>(endpoint, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse suppression utilisateur:', response.body);
      return response.body || { success: true };
    }),
    catchError((error) => {
      console.error('❌ Erreur deleteUser:', error);
      return this.handleError(error);
    }),
    finalize(() => this.setLoading(false))
  );
}



// ========== MÉTHODE DELETE USER (SUPPRESSION DÉFINITIVE DE LA BASE DE DONNÉES) ==========
deleteUserFromDatabase(id: string): Observable<any> {
  this.setLoading(true);

  console.log('🗑️ Suppression définitive de la base de données - ID:', id);

  // Vérifier les permissions
  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut supprimer définitivement des utilisateurs',
      status: 403
    }));
  }

  // Vérifier que l'utilisateur ne supprime pas son propre compte
  const currentUser = this.getCurrentUser();
  if (currentUser?.publicId === id) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Vous ne pouvez pas supprimer votre propre compte',
      status: 400
    }));
  }

  // Construire l'URL avec le nouvel endpoint
  const url = `${this.API_URL}/usersDeleteDatabase/${id}`;
  console.log('📤 URL de suppression définitive:', url);

  return this.http.delete<any>(url, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse suppression définitive:', {
        status: response.status,
        body: response.body,
        statusText: response.statusText
      });
      
      // Retourner le body ou un objet de succès
      return response.body || { 
        success: true, 
        message: 'Utilisateur supprimé définitivement de la base de données avec succès' 
      };
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur suppression définitive:', error);
      
      // Gestion détaillée des erreurs
      let errorMessage = 'Erreur lors de la suppression définitive de la base de données';
      let statusCode = error.status || 500;
      
      if (error.status === 404) {
        errorMessage = 'Utilisateur non trouvé dans la base de données';
      } else if (error.status === 403) {
        errorMessage = 'Accès refusé - Permissions insuffisantes';
      } else if (error.status === 400) {
        errorMessage = error.error?.message || 'Requête invalide';
      } else if (error.status === 409) {
        errorMessage = 'Impossible de supprimer - L\'utilisateur a des données associées (contraintes d\'intégrité)';
      } else if (error.status === 500) {
        errorMessage = 'Erreur serveur lors de la suppression définitive';
      }
      
      return throwError(() => ({
        message: errorMessage,
        status: statusCode,
        details: error.error?.details || error.error,
        originalError: error
      }));
    }),
    finalize(() => this.setLoading(false))
  );
}

  // ========== MÉTHODE ENABLE/DISABLE USER ==========
enableUser(id: string): Observable<any> {
  this.setLoading(true);

  console.log('🔄 Activation/désactivation utilisateur ID:', id);

  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut modifier l\'état des utilisateurs',
      status: 403
    }));
  }

  // CORRECTION: Utiliser le bon endpoint
  const url = `${this.API_URL}/user-enable-true/${id}`;
  console.log('📤 URL appelée:', url);

  // Note: Le endpoint est un GET mais modifie l'état (pas idéal mais c'est comme ça)
  return this.http.get<any>(url, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse activation utilisateur:', response);
      console.log('✅ Statut:', response.status);
      console.log('✅ Body:', response.body);
      
      // Retourner le body ou un objet de succès
      return response.body || { success: true, message: 'Statut utilisateur modifié avec succès' };
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur activation utilisateur:', error);
      
      let errorMessage = 'Erreur lors de l\'activation/désactivation';
      
      if (error.status === 404) {
        errorMessage = 'Utilisateur non trouvé';
      } else if (error.status === 403) {
        errorMessage = 'Accès refusé - Permissions insuffisantes';
      } else if (error.status === 500) {
        errorMessage = 'Erreur serveur lors de l\'activation/désactivation';
      }
      
      return throwError(() => ({
        message: errorMessage,
        status: error.status,
        originalError: error
      }));
    }),
    finalize(() => this.setLoading(false))
  );
}

  // ========== MÉTHODE CHANGE PASSWORD ==========
  changePassword(id: string, passwordDTO: PasswordDTO): Observable<any> {
    this.setLoading(true);

    console.log('🔐 Changement mot de passe utilisateur ID:', id);

    const currentUser = this.getCurrentUser();
    if (!this.canManageUsers() && id !== currentUser?.publicId) {
      this.setLoading(false);
      return throwError(() => ({
        message: 'Accès refusé - Vous ne pouvez modifier que votre propre mot de passe',
        status: 403
      }));
    }

    return this.http.put<any>(`${this.API_URL}/users/change_password/${id}`, passwordDTO, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        console.log('✅ Réponse changement mot de passe:', response.body);
        return response.body;
      }),
      catchError(this.handleError),
      finalize(() => this.setLoading(false))
    );
  }

  // ========== MÉTHODES CRUD POUR LES UTILISATEURS ==========
getAllUsers(): Observable<UserRoleResponse[]> {
  this.setLoading(true);

  console.log('📥 Récupération de tous les utilisateurs');

  const token = this.tokenService.getToken();
  if (!token) {
    this.setLoading(false);
    return throwError(() => new Error('Non authentifié'));
  }

  if (!this.canManageUsers()) {
    // ... code existant ...
  }

  return this.http.get<any>(`${this.API_URL}/users`, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      const responseData = response.body;
      console.log('✅ Réponse get all users - Structure complète:', JSON.stringify(responseData, null, 2));

      let usersData: any[] = [];

      if (Array.isArray(responseData)) {
        usersData = responseData;
      } else if (responseData?.data && Array.isArray(responseData.data)) {
        usersData = responseData.data;
      } else if (responseData?.content && Array.isArray(responseData.content)) {
        usersData = responseData.content;
      }

      console.log(`📊 ${usersData.length} utilisateurs trouvés dans la réponse`);

      const users: UserRoleResponse[] = usersData.map((user: any) => {
        // Log détaillé de chaque utilisateur
        console.log(`📦 Utilisateur ${user.username || 'inconnu'}:`, {
          id: user.id,
          publicId: user.publicId,
          fullName: user.fullName,
          username: user.username,
          email: user.email
        });

        return {
          id: user.id || 0,
          publicId: user.publicId || user.id?.toString() || '',
          fullName: user.fullName || user.nom || user.username || '',
          username: user.username || '',
          email: user.email || null,
          roles: user.roles || 'USER',
          enable: user.enable !== false,
          filiale: user.filiale || '',
          observation: user.observation || '',
          premiereConnexion: user.premiereConnexion || false,
          createdAt: user.createdAt ? new Date(user.createdAt) : new Date(),
          lastModifiedAt: user.lastModifiedAt ? new Date(user.lastModifiedAt) : new Date()
        };
      });

      console.log(`✅ ${users.length} utilisateurs transformés`);
      console.log('📋 Liste des publicIds:', users.map(u => ({ 
        username: u.username, 
        publicId: u.publicId,
        id: u.id 
      })));

      return users;
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur récupération utilisateurs:', error);
      return this.handleError(error);
    }),
    finalize(() => this.setLoading(false))
  );
}


// Dans AuthService
checkUserExists(id: string): Observable<boolean> {
  console.log('🔍 Vérification existence utilisateur:', id);
  
  return this.http.get<any>(`${this.API_URL}/users/${id}`, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Utilisateur trouvé:', response.body);
      return true;
    }),
    catchError(error => {
      console.error('❌ Utilisateur non trouvé:', error);
      return of(false);
    })
  );
}
// Ajouter cette méthode utilitaire dans le service
private validateUUID(uuid: string): boolean {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidPattern.test(uuid);
}

// Ajouter cette méthode pour déboguer les utilisateurs
debugUsers(users: UserRoleResponse[]): void {
  console.log('=== DÉBOGAGE DES UTILISATEURS ===');
  console.log(`Nombre total: ${users.length}`);
  
  users.forEach((user, index) => {
    console.log(`\n--- Utilisateur ${index + 1} ---`);
    console.log('Username:', user.username);
    console.log('FullName:', user.fullName);
    console.log('publicId:', user.publicId);
    console.log('publicId valide:', this.validateUUID(user.publicId));
    console.log('ID numérique:', user.id);
    console.log('Rôle:', user.roles);
    console.log('Email:', user.email);
    console.log('Filiale:', user.filiale);
    console.log('Enable:', user.enable);
  });
  
  console.log('=== FIN DÉBOGAGE ===');
}



getUserById(id: string): Observable<UserRoleResponse> {
  this.setLoading(true);

  console.log('📥 Récupération utilisateur par ID:', id);

  const currentUser = this.getCurrentUser();

  if (!this.canManageUsers() && id !== currentUser?.publicId) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Vous ne pouvez voir que votre propre profil',
      status: 403
    }));
  }

  return this.http.get<any>(`${this.API_URL}/users/${id}`, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      const userData = response.body;
      console.log('✅ Réponse get user by id:', userData);

      return {
        id: userData.id || 0,
        publicId: userData.publicId || userData.id || id,
        fullName: userData.fullName || userData.nom || userData.username || '',
        username: userData.username || '',
        email: userData.email || null,
        roles: userData.roles || 'USER',
        enable: userData.enable !== false,
        filiale: userData.filiale || '',
        observation: userData.observation || '',
        premiereConnexion: userData.premiereConnexion || false,
        createdAt: userData.createdAt ? new Date(userData.createdAt) : new Date(),
        lastModifiedAt: userData.lastModifiedAt ? new Date(userData.lastModifiedAt) : new Date()
      };
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur récupération utilisateur par ID:', error);

      if (currentUser && id === currentUser.publicId) {
        console.log('📋 Utilisation des données locales pour l\'utilisateur courant');
        const userResponse: UserRoleResponse = {
          id: currentUser.id || 0,
          publicId: currentUser.publicId || '',
          fullName: currentUser.nom || currentUser.fullName || '',
          username: currentUser.username || '',
          email: currentUser.email || null,
          roles: currentUser.roles || 'USER',
          enable: currentUser.enable !== false,
          filiale: currentUser.filiale || '',
          observation: currentUser.observation || '',
          premiereConnexion: currentUser.premiereConnexion || false,
          createdAt: currentUser.createdAt ? new Date(currentUser.createdAt) : new Date(),
          lastModifiedAt: currentUser.lastModifiedAt ? new Date(currentUser.lastModifiedAt) : new Date()
        };
        return of(userResponse);
      }

      return this.handleError(error);
    }),
    finalize(() => this.setLoading(false))
  );
}

  // ========== TRANSFORMATION DES DONNÉES ==========
private transformToBackendDTO(data: SignUpRequest): any {
  const backendData: any = {
    fullName: data.nom ? String(data.nom).trim() : '',
    username: data.username ? String(data.username).trim() : '',
    roles: data.roles ? String(data.roles).toUpperCase().replace('ROLE_', '') : 'USER',
    enable: data.enable !== undefined ? data.enable : true
  };

  if (data.password && data.password.trim()) {
    backendData.password = data.password;
  }

  if (data.filiale && data.filiale.trim()) {
    backendData.filiale = String(data.filiale).trim();
  }

  if (data.email && data.email.trim()) {
    backendData.email = String(data.email).trim();
  }


  return backendData;
}


  // ========== MÉTHODES D'AUTHENTIFICATION ==========
  login(credentials: LoginDTO): Observable<AuthenticationResponse> {
    this.setLoading(true);

    console.log('🔐 Tentative de connexion:', credentials.username);

    return this.http.post<AuthenticationResponse>(`${this.API_URL}/login`, credentials, {
      observe: 'response'
    }).pipe(
      tap(response => {
        console.log('✅ Réponse login:', response.body);

        if (!response?.body) {
          throw new Error('Réponse vide du serveur');
        }

        const responseBody = response.body;

        const token = responseBody?.accessToken || responseBody?.token;

        if (!token) {
          throw new Error('Aucun token dans la réponse du serveur');
        }

        this.tokenService.saveToken(token);
        console.log('💾 Token sauvegardé');

        const normalizedUser = this.tokenService.extractUserFromLoginResponse(responseBody);
        if (normalizedUser) {
          this.tokenService.saveUser(normalizedUser);
          this.currentUserSubject.next(normalizedUser);
          this.isAuthenticatedSubject.next(true);
          console.log('👤 Utilisateur sauvegardé:', normalizedUser.username);
        } else {
          console.error('❌ Impossible d\'extraire l\'utilisateur de la réponse');
        }

        this.router.navigate(['/accueil/dashboard']);
      }),
      map(response => response.body as AuthenticationResponse),
      catchError(this.handleError),
      finalize(() => this.setLoading(false))
    );
  }

  // ========== GESTION DE SESSION ==========
  logout(): void {
    console.log('🚪 Déconnexion en cours...');
    this.clearAuthData();
    this.router.navigate(['/login']);
  }

  private clearAuthData(): void {
    this.tokenService.clearAuthData();
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  isAuthenticated(): boolean {
    const token = this.tokenService.getToken();
    if (!token) {
      this.isAuthenticatedSubject.next(false);
      return false;
    }

    if (this.tokenService.isTokenExpired()) {
      console.warn('⏰ Token expiré');
      this.clearAuthData();
      return false;
    }

    const user = this.getCurrentUser();
    const isAuth = !!user;
    this.isAuthenticatedSubject.next(isAuth);
    return isAuth;
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }

  // ========== MÉTHODES DE PROFIL ==========
  getUserProfile(): Observable<ProfileData> {
    this.setLoading(true);

    const user = this.getCurrentUser();
    if (!user) {
      this.setLoading(false);
      return throwError(() => new Error('Utilisateur non authentifié'));
    }

    console.log('👤 Récupération du profil pour:', user.username);

    return this.getUserById(user.publicId || '').pipe(
      map(userData => ({
        id: userData.id,
        publicId: userData.publicId,
        nom: userData.fullName,
        username: userData.username,
        email: userData.email || '',
        roles: userData.roles,
        enable: userData.enable,
        filiale: userData.filiale || '',
        observation: userData.observation || '',
        premiereConnexion: userData.premiereConnexion || false,
        createdAt: userData.createdAt,
        lastModifiedAt: userData.lastModifiedAt
      })),
      catchError(this.handleError),
      finalize(() => this.setLoading(false))
    );
  }

/**
 * Mettre à jour le profil d'un utilisateur (pour l'utilisateur lui-même)
 * Endpoint: /api/v1/usersProfil/{id}
 */
// Dans AuthService

/**
 * Mettre à jour le profil de l'utilisateur connecté
 * Endpoint: /api/v1/usersProfil/{id}
 */
updateUserProfile(profileData: UpdateProfileRequest): Observable<ProfileResponse> {
  this.setLoading(true);

  const currentUser = this.getCurrentUser();
  if (!currentUser) {
    this.setLoading(false);
    return throwError(() => new Error('Utilisateur non authentifié'));
  }

  console.log('📝 Mise à jour du profil pour:', currentUser.username);
  console.log('📤 Données reçues:', profileData);

  const userId = currentUser.publicId;
  if (!userId) {
    this.setLoading(false);
    return throwError(() => new Error('ID utilisateur manquant'));
  }

  // Vérifier le format UUID
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(userId)) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Format d\'identifiant invalide',
      status: 400
    }));
  }

  // Convertir UpdateProfileRequest en ProfilUserDTO pour l'API
  const profilDTO: ProfilUserDTO = {
    fullName: profileData.nom,
    username: profileData.username,
    email: profileData.email || null,
    publicId: userId
  };

  console.log('📤 Données envoyées à l\'API:', profilDTO);

  const url = `${this.API_URL}/usersProfil/${userId}`;
  console.log('📤 URL:', url);

  return this.http.put<any>(url, profilDTO, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réception de la réponse:');
      console.log('   - Status:', response.status);
      console.log('   - Body:', response.body);

      // Mettre à jour l'utilisateur courant dans le storage
      if (currentUser) {
        const updatedUser = {
          ...currentUser,
          fullName: profileData.nom,
          nom: profileData.nom,
          username: profileData.username,
          email: profileData.email || currentUser.email,
          filiale: profileData.filiale || currentUser.filiale,
          observation: profileData.observation || currentUser.observation,
          premiereConnexion: profileData.premiereConnexion || currentUser.premiereConnexion
        };
        
        console.log('🔄 Mise à jour de l\'utilisateur courant:', updatedUser);
        this.tokenService.saveUser(updatedUser);
        this.currentUserSubject.next(updatedUser);
      }

      // Construire la réponse au format attendu par le composant
      const profileResponse: ProfileResponse = {
        success: true,
        message: 'Profil mis à jour avec succès',
        user: {
          id: currentUser?.id || 0,
          publicId: currentUser?.publicId || '',
          nom: profileData.nom,
          username: profileData.username,
          email: profileData.email || '',
          roles: currentUser?.roles || '',
          enable: currentUser?.enable || true,
          filiale: profileData.filiale || '',
          observation: profileData.observation || '',
          premiereConnexion: profileData.premiereConnexion || false,
          createdAt: currentUser?.createdAt,
          lastModifiedAt: new Date()
        }
      };

      return profileResponse;
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur détaillée:');
      console.error('   - Status:', error.status);
      console.error('   - Message:', error.message);
      console.error('   - Error:', error.error);

      let errorMessage = 'Erreur lors de la mise à jour du profil';
      let statusCode = error.status || 500;

      if (error.status === 404) {
        errorMessage = 'Utilisateur non trouvé';
      } else if (error.status === 403) {
        errorMessage = 'Accès refusé';
      } else if (error.status === 400) {
        if (error.error?.message?.includes('username')) {
          errorMessage = 'Ce nom d\'utilisateur est déjà pris';
        } else if (error.error?.message?.includes('email')) {
          errorMessage = 'Cet email est déjà utilisé';
        } else {
          errorMessage = error.error?.message || 'Données invalides';
        }
      } else if (error.status === 401) {
        errorMessage = 'Session expirée';
      }

      return throwError(() => ({
        success: false,
        message: errorMessage,
        status: statusCode,
        error: error.error
      }));
    }),
    finalize(() => {
      console.log('🔚 Finalisation de la requête');
      this.setLoading(false);
    })
  );
}


  changeCurrentUserPassword(passwordData: ChangePasswordRequest): Observable<any> {
    const user = this.getCurrentUser();
    if (!user) {
      return throwError(() => new Error('Utilisateur non authentifié'));
    }

    console.log('🔐 Changement de mot de passe pour:', user.username);

    const passwordDTO: PasswordDTO = {
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword
    };

    return this.changePassword(user.publicId || '', passwordDTO);
  }

  // ========== MÉTHODES POUR FILIALES ==========
  getAllFiliales(): Observable<Filiale[]> {
    if (this.filialesLoaded && this.filialesCache.length > 0) {
      return of(this.filialesCache);
    }

    console.log('🏢 Récupération des filiales...');

    return this.http.get<any>(`${this.API_URL}/filiale/allWithoutPagination`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const responseData = response.body;
        console.log('✅ Réponse filiales:', responseData);

        let filialesData: Filiale[] = [];

        if (responseData?.code === 200) {
          if (responseData.data?.content && Array.isArray(responseData.data.content)) {
            filialesData = responseData.data.content;
          } else if (Array.isArray(responseData.data)) {
            filialesData = responseData.data;
          }
        } else if (Array.isArray(responseData)) {
          filialesData = responseData;
        }

        this.filialesCache = filialesData.map((filiale: any) => ({
          id: filiale.id,
          publicId: filiale.publicId || filiale.id?.toString() || '',
          nom: filiale.nom || filiale.name || '',
          code: filiale.code || filiale.abbreviation || '',
          adresse: filiale.adresse || filiale.address || '',
          ville: filiale.ville || filiale.city || '',
          pays: filiale.pays || filiale.country || '',
          telephone: filiale.telephone || filiale.phone || '',
          email: filiale.email || '',
          createdAt: filiale.createdAt ? new Date(filiale.createdAt) : undefined,
          lastModifiedAt: filiale.lastModifiedAt ? new Date(filiale.lastModifiedAt) : undefined
        }));

        this.filialesLoaded = true;
        console.log(`✅ ${this.filialesCache.length} filiales chargées avec succès`);
        return this.filialesCache;
      }),
      catchError((error) => {
        console.error('❌ Erreur lors du chargement des filiales:', error);

        if (error.status === 404) {
          return this.http.get<any>(`${this.API_URL}/filiale/all`, {
            headers: this.getHeaders(),
            params: new HttpParams().set('page', '0').set('size', '1000'),
            observe: 'response'
          }).pipe(
            map(response => {
              const responseData = response.body;

              let filialesData: Filiale[] = [];

              if (responseData?.code === 200 && responseData.data?.content) {
                filialesData = responseData.data.content;
              } else if (responseData?.code === 200 && Array.isArray(responseData.data)) {
                filialesData = responseData.data;
              }

              this.filialesCache = filialesData.map((filiale: any) => ({
                id: filiale.id,
                publicId: filiale.publicId || filiale.id?.toString() || '',
                nom: filiale.nom || filiale.name || '',
                code: filiale.code || filiale.abbreviation || '',
                adresse: filiale.adresse || filiale.address || '',
                ville: filiale.ville || filiale.city || '',
                pays: filiale.pays || filiale.country || '',
                telephone: filiale.telephone || filiale.phone || '',
                email: filiale.email || '',
                createdAt: filiale.createdAt ? new Date(filiale.createdAt) : undefined,
                lastModifiedAt: filiale.lastModifiedAt ? new Date(filiale.lastModifiedAt) : undefined
              }));

              this.filialesLoaded = true;
              return this.filialesCache;
            }),
            catchError(() => {
              this.filialesCache = [];
              this.filialesLoaded = true;
              return of([]);
            })
          );
        }

        this.filialesCache = [];
        this.filialesLoaded = true;
        return of([]);
      })
    );
  }

  getFilialeByNom(filialeNom: string): Observable<Filiale | null> {
    const cachedFiliale = this.filialesCache.find(f => f.nom === filialeNom);
    if (cachedFiliale) {
      return of(cachedFiliale);
    }

    return this.getAllFiliales().pipe(
      map(filiales => {
        const filiale = filiales.find(f => f.nom === filialeNom);
        return filiale || null;
      }),
      catchError(() => of(null))
    );
  }

  getFilialeById(publicId: string): Observable<Filiale | null> {
    const cachedFiliale = this.filialesCache.find(f => f.publicId === publicId);
    if (cachedFiliale) {
      return of(cachedFiliale);
    }

    return this.http.get<any>(`${this.API_URL}/filiale/get/${publicId}`, {
      headers: this.getHeaders(),
      observe: 'response'
    }).pipe(
      map(response => {
        const responseData = response.body;

        if (responseData?.code === 200 && responseData.data) {
          const filialeData = responseData.data;

          const filiale: Filiale = {
            id: filialeData.id,
            publicId: filialeData.publicId || filialeData.id?.toString() || publicId,
            nom: filialeData.nom || '',
            code: filialeData.code || '',
            adresse: filialeData.adresse || '',
            ville: filialeData.ville || '',
            pays: filialeData.pays || '',
            telephone: filialeData.telephone || '',
            email: filialeData.email || '',
            createdAt: filialeData.createdAt ? new Date(filialeData.createdAt) : undefined,
            lastModifiedAt: filialeData.lastModifiedAt ? new Date(filialeData.lastModifiedAt) : undefined
          };

          const index = this.filialesCache.findIndex(f => f.publicId === publicId);
          if (index === -1) {
            this.filialesCache.push(filiale);
          } else {
            this.filialesCache[index] = filiale;
          }

          return filiale;
        }

        return null;
      }),
      catchError(() => {
        return of(null);
      })
    );
  }

  refreshFilialesCache(): Observable<Filiale[]> {
    this.filialesLoaded = false;
    this.filialesCache = [];
    return this.getAllFiliales();
  }

  getFilialeNameById(filialeId: string): string {
    if (!filialeId || filialeId.trim() === '') return 'Non assigné';

    const filiale = this.filialesCache.find(f => f.publicId === filialeId);

    if (filiale) {
      return filiale.nom;
    }

    if (!this.filialesLoaded) {
      this.getAllFiliales().subscribe();
    }

    return `Filiale (${filialeId.substring(0, 8)}...)`;
  }

  getFilialeNameByNom(filialeNom: string): string {
    if (!filialeNom || filialeNom.trim() === '') return 'Non assigné';
    return filialeNom;
  }

  getUserFilialeNom(): string {
    const user = this.getCurrentUser();
    return user?.filiale || '';
  }

  getUserFilialeNomObservable(): Observable<string> {
    return new Observable<string>(observer => {
      const user = this.getCurrentUser();

      if (!user) {
        observer.next('');
        observer.complete();
        return;
      }

      observer.next(user.filiale || '');
      observer.complete();
    });
  }

  getCurrentUserFiliale(): string | null {
    const user = this.getCurrentUser();
    return user?.filiale || null;
  }

  getCurrentUserFilialeNom(): Observable<string | null> {
    return new Observable(observer => {
      const user = this.getCurrentUser();

      if (!user) {
        observer.next(null);
        observer.complete();
        return;
      }

      observer.next(user.filiale || null);
      observer.complete();
    });
  }

  // ========== GESTION DES RÔLES ==========
  getUserRole(): string {
    const user = this.getCurrentUser();
    return user?.roles || '';
  }

  getUserRoleEnum(): UserRole {
    const roleString = this.getUserRole().toUpperCase();

    switch (roleString) {
      case 'ADMIN': return UserRole.ADMIN;
      case 'DGAP': return UserRole.DGAP;
      case 'DSL': return UserRole.DSL;
      case 'CE': return UserRole.CE;
      case 'USER': return UserRole.USER;
      case 'SUPPORT': return UserRole.SUPPORT;
      default: return UserRole.USER;
    }
  }

  getUserName(): string {
    const user = this.getCurrentUser();
    return user?.nom || user?.username || 'Utilisateur';
  }

  // ========== MÉTHODES UTILITAIRES ==========
  private setLoading(loading: boolean): void {
    this.loadingSubject.next(loading);
  }

  private initializeFromStorage(): void {
    const token = this.tokenService.getToken();
    const user = this.tokenService.getUser();

    console.log('🔍 Initialisation depuis storage...');

    if (token && user) {
      if (this.tokenService.isTokenExpired()) {
        console.warn('⏰ Token expiré au démarrage, nettoyage...');
        this.clearAuthData();
        return;
      }

      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(true);
      console.log('✅ Utilisateur restauré depuis storage:', user.username);
    } else {
      console.log('ℹ️ Aucun utilisateur trouvé dans le storage');
    }
  }

  // ========== AUTRES MÉTHODES ==========
  getAllRoles(): Observable<RoleDTO[]> {
    this.setLoading(true);

    console.log('🎭 Récupération des rôles...');

    if (!this.canManageUsers()) {
      const basicRoles: RoleDTO[] = [
        { id: 1, name: 'Utilisateur' },
        { id: 2, name: 'Chef d\'équipe' },
        { id: 3, name: 'Support' }
      ];
      this.setLoading(false);
      return of(basicRoles);
    }

    return this.http.get<RoleDTO[]>(`${this.API_URL}/role`, {
      headers: this.getHeaders()
    }).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('❌ Erreur récupération rôles:', error);
        return of([
          { id: 1, name: 'Administrateur' },
          { id: 2, name: 'Directeur Général Adjoint Planification' },
          { id: 3, name: 'Directeur Secteur Logistique' },
          { id: 4, name: 'Chef d\'équipe' },
          { id: 5, name: 'Utilisateur' },
          { id: 6, name: 'Support' }
        ]);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  getHistory(): Observable<HistoryResponse[]> {
    this.setLoading(true);

    console.log('📜 Récupération de l\'historique...');

    return this.http.get<HistoryResponse[]>(`${this.API_URL}/history`, {
      headers: this.getHeaders()
    }).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('❌ Erreur récupération historique:', error);

        const currentUser = this.getCurrentUser();
        if (currentUser) {
          // CORRECTION : Créer un HistoryResponse compatible
          const fallbackHistory: HistoryResponse[] = [{
            id: 1,
            action: 'Connexion',
            timestamp: new Date(),
            user: {
              id: currentUser.id,
              publicId: currentUser.publicId || '',
              nom: currentUser.nom,
              username: currentUser.username,
              email: currentUser.email || '',
              roles: currentUser.roles,
              enable: currentUser.enable,
              filiale: currentUser.filiale || '',
              observation: '',
              premiereConnexion: false,
              createdAt: new Date(),
              lastModifiedAt: new Date()
            }
          }];
          return of(fallbackHistory);
        }

        return of([]);
      }),
      finalize(() => this.setLoading(false))
    );
  }

  // CORRECTION : Méthode simplifiée pour l'historique utilisateur
  getUserHistory(): Observable<Array<{
    id: number;
    action: string;
    timestamp: Date;
    user: string;
  }>> {
    try {
      const user = this.getCurrentUser();
      if (!user) {
        return throwError(() => new Error('Utilisateur non authentifié'));
      }

      return this.getHistory().pipe(
        map(history => {
          const historyItems = history || [];

          if (historyItems.length === 0) {
            return [];
          }

          return historyItems
            .filter((item: HistoryResponse) => {
              return item.user &&
                (item.user.id === user.id ||
                  item.user.username === user.username);
            })
            .map((item: HistoryResponse) => ({
              id: item.id,
              action: item.action,
              timestamp: item.timestamp ? new Date(item.timestamp) : new Date(),
              user: item.user?.username || user.username
            }));
        }),
        catchError(() => {
          return of([]);
        })
      );
    } catch (error: any) {
      return throwError(() => error);
    }
  }

  debugAuth(): void {
    console.log('=== DEBUG AUTH SERVICE ===');
    console.log('1. Token présent:', !!this.tokenService.getToken());
    console.log('2. Token expiré:', this.tokenService.isTokenExpired());
    console.log('3. CurrentUser:', this.currentUserSubject.value);
    console.log('4. isAuthenticated:', this.isAuthenticatedSubject.value);
    console.log('5. UserRole:', this.getUserRole());
    console.log('6. UserName:', this.getUserName());
    console.log('7. Loading:', this.loadingSubject.value);
    console.log('8. Is Admin?:', this.isAdmin());
    console.log('9. Is CE?:', this.isCE());
    console.log('10. Is DSL?:', this.isDSL());
    console.log('11. Is DGAP?:', this.isDGAP());
    console.log('12. Is Support?:', this.isSupport());
    console.log('13. User enabled?:', this.isUserEnabled());
    console.log('14. Filiales chargées:', this.filialesCache.length);

    const tokenTest = this.tokenService.testCurrentToken();
    console.log('15. État du token:', tokenTest.status, tokenTest.details);

    const decoded = this.tokenService.decodeToken();
    console.log('16. Token décodé:', decoded);

    console.log('17. URL API:', this.API_URL);

    console.log('=== FIN DEBUG ===');
  }

  testBackendConnection(): Observable<any> {
    this.setLoading(true);

    console.log('🔌 Test connexion backend...');

    return this.http.get(`${this.API_URL}/actuator/health`, {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    }).pipe(
      map(response => {
        return { status: 'ok', message: 'Backend en ligne', data: response };
      }),
      catchError(() => {
        return this.http.get(`${this.API_URL}/login/health`, {
          responseType: 'text'
        }).pipe(
          map(response => {
            return { status: 'ok', message: response };
          }),
          catchError(() => {
            return of({
              status: 'error',
              message: 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.'
            });
          })
        );
      }),
      finalize(() => this.setLoading(false))
    );
  }

  // ========== MÉTHODES POUR FILTRER PAR FILIALE ==========
  getFilteredRequestParams(params: HttpParams = new HttpParams()): HttpParams {
    if (this.shouldFilterByFiliale()) {
      const filialeNom = this.getCurrentUserFiliale();
      if (filialeNom) {
        return params.set('filiale', filialeNom);
      }
    }
    return params;
  }

  getFilteredHeaders(): HttpHeaders {
    let headers = this.getHeaders();

    if (this.shouldFilterByFiliale()) {
      const filialeNom = this.getCurrentUserFiliale();
      if (filialeNom) {
        headers = headers.set('X-User-Filiale', filialeNom);
      }
    }

    return headers;
  }

  filterByUserFiliale<T extends { filiale?: string }>(items: T[]): T[] {
    if (!this.shouldFilterByFiliale() || items.length === 0) {
      return items;
    }

    const userFiliale = this.getCurrentUserFiliale();
    if (!userFiliale) {
      return items;
    }

    return items.filter(item => {
      const itemFiliale = item.filiale;
      return itemFiliale === userFiliale;
    });
  }

  canAccessResource(resourceFilialeNom: string): boolean {
    if (!this.shouldFilterByFiliale()) {
      return true;
    }

    const userFilialeNom = this.getCurrentUserFiliale();
    return userFilialeNom === resourceFilialeNom;
  }

  checkAdminStatus(): { isAdmin: boolean; message: string } {
    const isAuthenticated = this.isAuthenticated();
    const user = this.getCurrentUser();
    const isAdmin = user?.roles === 'ADMIN';

    if (!isAuthenticated) {
      return { isAdmin: false, message: 'Non authentiqué' };
    }

    if (!isAdmin) {
      return { isAdmin: false, message: 'Rôle insuffisant' };
    }

    return { isAdmin: true, message: 'Administrateur connecté' };
  }

  // ========== MÉTHODE POUR VÉRIFIER L'ACCÈS ==========
  checkAccessPermission(): Observable<boolean> {
    console.log('🔐 Vérification des permissions d\'accès...');

    const token = this.tokenService.getToken();
    if (!token) {
      return of(false);
    }

    return this.http.get(`${this.API_URL}/auth/check`, {
      headers: this.getHeaders()
    }).pipe(
      map(() => true),
      catchError(() => {
        return of(false);
      })
    );
  }

  // ========== MÉTHODE POUR OBTENIR LES RÔLES AU FORMAT STRING ==========
  getAvailableRoles(): Observable<{ value: string, label: string }[]> {
    console.log('🎭 Récupération des rôles disponibles...');

    return this.getAllRoles().pipe(
      map((roles: RoleDTO[]) => {
        return roles.map(role => ({
          value: role.name.toUpperCase().replace(/ /g, '_'),
          label: role.name
        }));
      }),
      catchError(() => {
        return of([
          { value: 'ADMIN', label: 'Administrateur' },
          { value: 'DGAP', label: 'Directeur Général Adjoint Planification' },
          { value: 'DSL', label: 'Directeur Secteur Logistique' },
          { value: 'CE', label: 'Chef d\'équipe' },
          { value: 'USER', label: 'Utilisateur' },
          { value: 'SUPPORT', label: 'Support' }
        ]);
      })
    );
  }

  // ========== MÉTHODE POUR VALIDER LES RÔLES ==========
  validateRole(role: string): string {
    const normalizedRole = role.replace('ROLE_', '').toUpperCase();

    const validRoles = ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'];

    if (validRoles.includes(normalizedRole)) {
      return normalizedRole;
    }

    console.warn(`⚠️ Rôle non valide: ${role}, utilisation de USER par défaut`);
    return 'USER';
  }




  // ========== MÉTHODE D'INITIALISATION DE MOT DE PASSE ==========
/**
 * Initialise/réinitialise le mot de passe d'un utilisateur par son ID
 * Endpoint: PUT /api/v1/users/initialize_password/{id}
 * @param id L'UUID de l'utilisateur
 * @returns Observable<any>
 */
initializePassword(id: string): Observable<any> {
  this.setLoading(true);

  console.log('🔑 Initialisation du mot de passe pour l\'utilisateur ID:', id);

  // Vérifier les permissions
  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut initialiser/réinitialiser les mots de passe',
      status: 403
    }));
  }

  // Vérifier que l'utilisateur ne réinitialise pas son propre mot de passe (optionnel)
  const currentUser = this.getCurrentUser();
  if (currentUser?.publicId === id) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Vous ne pouvez pas initialiser votre propre mot de passe. Utilisez plutôt la fonction de changement de mot de passe.',
      status: 400
    }));
  }

  // Valider le format UUID
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(id)) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Format d\'identifiant utilisateur invalide',
      status: 400
    }));
  }

  const url = `${this.API_URL}/users/initialize_password/${id}`;
  console.log('📤 URL d\'initialisation:', url);

  return this.http.put<any>(url, {}, {  // Corps vide car l'API ne nécessite probablement pas de données
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => {
      console.log('✅ Réponse initialisation mot de passe:', {
        status: response.status,
        body: response.body,
        statusText: response.statusText
      });

      // Retourner le body ou un objet de succès
      return response.body || { 
        success: true, 
        message: 'Mot de passe initialisé avec succès. L\'utilisateur pourra utiliser le mot de passe par défaut lors de sa prochaine connexion.' 
      };
    }),
    catchError((error: HttpErrorResponse) => {
      console.error('❌ Erreur initialisation mot de passe:', error);

      // Gestion détaillée des erreurs
      let errorMessage = 'Erreur lors de l\'initialisation du mot de passe';
      let statusCode = error.status || 500;

      if (error.status === 404) {
        errorMessage = 'Utilisateur non trouvé';
      } else if (error.status === 403) {
        errorMessage = 'Accès refusé - Permissions insuffisantes';
      } else if (error.status === 400) {
        errorMessage = error.error?.message || 'Requête invalide';
      } else if (error.status === 409) {
        errorMessage = 'Conflit - L\'utilisateur est peut-être déjà en cours de modification';
      } else if (error.status === 500) {
        errorMessage = 'Erreur serveur lors de l\'initialisation du mot de passe';
      }

      return throwError(() => ({
        success: false,
        message: errorMessage,
        status: statusCode,
        details: error.error?.details || error.error,
        originalError: error
      }));
    }),
    finalize(() => {
      console.log('🔚 Finalisation de l\'initialisation du mot de passe');
      this.setLoading(false);
    })
  );
}

// Version alternative si l'API attend un corps avec le nouveau mot de passe
initializePasswordWithDTO(id: string, passwordDTO?: PasswordDTO): Observable<any> {
  this.setLoading(true);

  console.log('🔑 Initialisation du mot de passe (avec DTO) pour l\'utilisateur ID:', id);

  if (!this.canManageUsers()) {
    this.setLoading(false);
    return throwError(() => ({
      message: 'Accès refusé - Seul un administrateur peut initialiser les mots de passe',
      status: 403
    }));
  }

  // Si aucun DTO n'est fourni, créer un DTO par défaut
  const dto = passwordDTO || {
    newPassword: 'Default123!', // Ou générer un mot de passe aléatoire
    // currentPassword n'est pas nécessaire pour l'admin
  };

  const url = `${this.API_URL}/users/initialize_password/${id}`;

  return this.http.put<any>(url, dto, {
    headers: this.getHeaders(),
    observe: 'response'
  }).pipe(
    map(response => response.body || { success: true }),
    catchError(this.handleError),
    finalize(() => this.setLoading(false))
  );
}
}