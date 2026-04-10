import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { ProfileData, UpdateProfileRequest, ProfileResponse, ChangePasswordRequest } from '../../Model/profile';
import { AuthService, Filiale } from '../Auth/auth.service';
import { UserRoleResponse } from '../../Model/user';
import { Roles } from '../Auth/roles';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css']
})
export class ProfileComponent implements OnInit, OnDestroy {
  // Données du profil
  profileData: ProfileData = {
    id: 0,
    publicId: '',
    nom: '',
    username: '',
    email: '',
    roles: '',
    enable: true,
    filiale: '',
    observation: '',
    premiereConnexion: false
  };

  // Pour l'édition
  editMode: boolean = false;
  editProfileData: UpdateProfileRequest = {
    nom: '',
    username: '',
    email: '',
    filiale: '',
    observation: '',
    premiereConnexion: false
  };

  // Pour le changement de mot de passe
  changePasswordMode: boolean = false;
  passwordData: ChangePasswordRequest = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  };

  // États
  isLoading: boolean = false;
  isSaving: boolean = false;
  isChangingPassword: boolean = false;
  errorMessage: string = '';
  successMessage: string = '';

  // Historique
  userHistory: any[] = [];
  showHistory: boolean = false;

  // Affichage du mot de passe
  showCurrentPassword: boolean = false;
  showNewPassword: boolean = false;
  showConfirmPassword: boolean = false;

  // Filiales pour le dropdown
  filiales: Filiale[] = [];
  isLoadingFiliales: boolean = false;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.initializeComponent();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeComponent(): void {
    console.log('🔍 Initialisation du composant Profile...');
    
    // Vérifier l'authentification
    if (!this.authService.isAuthenticated()) {
      console.log('⚠️ Non authentifié, redirection vers login...');
      this.errorMessage = '⚠️ Vous devez être connecté pour accéder à cette page.';
      
      setTimeout(() => {
        this.router.navigate(['/login'], { 
          queryParams: { 
            returnUrl: this.router.url,
            reason: 'non_authentifie' 
          } 
        });
      }, 1500);
      return;
    }
    
    // Écouter les erreurs d'authentification
    this.authService.authError$
      .pipe(takeUntil(this.destroy$))
      .subscribe((hasError: boolean) => {
        if (hasError) {
          console.log('🔴 Erreur d\'authentification détectée');
          this.handleAuthError('Session expirée');
        }
      });
    
    // Charger les données
    this.loadUserProfile();
    this.loadFiliales();
  }

  // ========== CHARGEMENT DES DONNÉES ==========

  loadUserProfile(): void {
    this.isLoading = true;
    this.errorMessage = '';
    
    this.authService.getUserProfile().pipe(
      finalize(() => this.isLoading = false)
    ).subscribe({
      next: (profile: ProfileData) => {
        console.log('✅ Profil chargé:', profile);
        this.profileData = profile;
        this.resetEditForm();
      },
      error: (error: any) => {
        console.error('❌ Erreur chargement profil:', error);
        
        // Gestion spécifique de l'erreur 401
        if (error.status === 401) {
          this.handleAuthError('Session expirée lors du chargement du profil');
        } else {
          const errorObj = error as { message?: string };
          this.errorMessage = errorObj?.message || 'Erreur lors du chargement du profil';
          
          // Essayer une approche alternative
          this.tryAlternativeProfileLoad();
        }
      }
    });
  }

  // Charger les filiales
  loadFiliales(): void {
    this.isLoadingFiliales = true;
    
    this.authService.getAllFiliales().pipe(
      finalize(() => this.isLoadingFiliales = false)
    ).subscribe({
      next: (filiales: Filiale[]) => {
        this.filiales = filiales;
        console.log(`✅ ${filiales.length} filiales chargées`);
      },
      error: (error: any) => {
        console.error('❌ Erreur chargement filiales:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée lors du chargement des filiales');
        } else {
          console.log('⚠️ Utilisation du cache pour les filiales');
          this.filiales = [];
        }
      }
    });
  }

  // ========== GESTION DES ERREURS D'AUTH ==========

  private handleAuthError(message: string): void {
    console.error('🔴 Erreur d\'authentification:', message);
    this.errorMessage = `${message}. Redirection vers la page de connexion...`;
    
    // Redirection différée
    setTimeout(() => {
      this.router.navigate(['/login'], {
        queryParams: { 
          expired: 'true',
          returnUrl: this.router.url,
          reason: 'auth_error'
        }
      });
    }, 1500);
  }

  // Méthode alternative pour charger le profil
  private tryAlternativeProfileLoad(): void {
    console.log('🔍 Tentative alternative de chargement du profil...');
    
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) {
      this.errorMessage = 'Utilisateur non authentifié';
      return;
    }
    
    this.authService.getAllUsers().pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (users: UserRoleResponse[]) => {
        const userData = users.find((u: UserRoleResponse) => 
          u.username === currentUser.username || 
          u.publicId === currentUser.publicId
        );
        
        if (userData) {
          this.profileData = {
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
          };
          this.resetEditForm();
          this.successMessage = 'Profil chargé avec succès (méthode alternative)';
          
          setTimeout(() => {
            this.successMessage = '';
          }, 3000);
        } else {
          this.errorMessage = 'Utilisateur non trouvé dans la liste';
        }
      },
      error: (error: any) => {
        console.error('❌ Échec méthode alternative:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        }
      }
    });
  }

  // ========== GESTION DU PROFIL ==========

  // Initialiser le formulaire d'édition
  resetEditForm(): void {
    this.editProfileData = {
      nom: this.profileData.nom || '',
      username: this.profileData.username || '',
      email: this.profileData.email || '',
      filiale: this.profileData.filiale || '',
      observation: this.profileData.observation || '',
      premiereConnexion: this.profileData.premiereConnexion || false
    };
  }

  // Activer le mode édition
  enableEditMode(): void {
    this.editMode = true;
    this.changePasswordMode = false;
    this.resetEditForm();
    this.clearMessages();
  }

  // Annuler l'édition
  cancelEdit(): void {
    this.editMode = false;
    this.resetEditForm();
    this.clearMessages();
  }

  // Sauvegarder les modifications
  saveProfile(): void {
    // Validation
    if (!this.editProfileData.nom?.trim()) {
      this.errorMessage = 'Le nom est obligatoire';
      return;
    }

    if (!this.editProfileData.username?.trim()) {
      this.errorMessage = 'Le nom d\'utilisateur est obligatoire';
      return;
    }

    this.isSaving = true;
    this.clearMessages();

    this.authService.updateUserProfile(this.editProfileData).pipe(
      finalize(() => this.isSaving = false)
    ).subscribe({
      next: (response: ProfileResponse) => {
        if (response?.success) {
          this.successMessage = 'Profil mis à jour avec succès';
          this.editMode = false;
          
          // Mettre à jour les données locales avec la réponse
          if (response.user) {
            this.profileData = {
              ...this.profileData,
              nom: response.user.nom,
              username: response.user.username,
              email: response.user.email || '',
              filiale: response.user.filiale || '',
              observation: response.user.observation || '',
              premiereConnexion: response.user.premiereConnexion || false,
              lastModifiedAt: new Date()
            };
          }
          
          setTimeout(() => {
            this.successMessage = '';
          }, 3000);
        } else {
          this.errorMessage = response?.message || 'Erreur lors de la mise à jour';
        }
      },
      error: (error: any) => {
        console.error('❌ Erreur mise à jour profil:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        } else {
          const errorObj = error as { message?: string };
          this.errorMessage = errorObj?.message || 'Erreur lors de la mise à jour du profil';
        }
      }
    });
  }

  // ========== CHANGEMENT DE MOT DE PASSE ==========

  // Activer le mode changement de mot de passe
  enableChangePassword(): void {
    this.changePasswordMode = true;
    this.editMode = false;
    this.passwordData = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };
    this.clearMessages();
  }

  // Annuler le changement de mot de passe
  cancelChangePassword(): void {
    this.changePasswordMode = false;
    this.clearMessages();
  }

  // Changer le mot de passe
  changePassword(): void {
    // Validation
    if (!this.passwordData.currentPassword) {
      this.errorMessage = 'Le mot de passe actuel est obligatoire';
      return;
    }

    if (!this.passwordData.newPassword) {
      this.errorMessage = 'Le nouveau mot de passe est obligatoire';
      return;
    }

    if (this.passwordData.newPassword.length < 6) {
      this.errorMessage = 'Le nouveau mot de passe doit contenir au moins 6 caractères';
      return;
    }

    if (this.passwordData.newPassword !== this.passwordData.confirmPassword) {
      this.errorMessage = 'Les nouveaux mots de passe ne correspondent pas';
      return;
    }

    this.isChangingPassword = true;
    this.clearMessages();

    this.authService.changeCurrentUserPassword(this.passwordData).pipe(
      finalize(() => this.isChangingPassword = false)
    ).subscribe({
      next: (response: any) => {
        this.successMessage = 'Mot de passe modifié avec succès';
        this.changePasswordMode = false;
        this.passwordData = {
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        };
        
        setTimeout(() => {
          this.successMessage = '';
        }, 3000);
      },
      error: (error: any) => {
        console.error('❌ Erreur changement mot de passe:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        } else if (error.status === 400) {
          this.errorMessage = 'Mot de passe actuel incorrect';
        } else {
          const errorObj = error as { message?: string };
          this.errorMessage = errorObj?.message || 'Erreur lors du changement de mot de passe';
        }
      }
    });
  }

  // ========== HISTORIQUE ==========

  // Charger l'historique
  loadUserHistory(): void {
    this.isLoading = true;
    
    this.authService.getUserHistory().pipe(
      finalize(() => {
        this.isLoading = false;
        console.log('✅ Chargement historique terminé');
      })
    ).subscribe({
      next: (history: any[]) => {
        console.log('✅ Historique chargé:', history.length, 'éléments');
        this.userHistory = history;
        this.showHistory = true;
      },
      error: (error: any) => {
        console.error('❌ Erreur chargement historique:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        } else {
          this.userHistory = [];
          this.showHistory = true;
          this.errorMessage = 'L\'historique n\'est pas disponible pour le moment';
          
          setTimeout(() => {
            this.errorMessage = '';
          }, 3000);
        }
      }
    });
  }

  // Masquer l'historique
  hideHistory(): void {
    this.showHistory = false;
    this.userHistory = [];
  }

  // ========== UTILITAIRES ==========

  // Formater la date
  formatDate(date: Date | string | undefined): string {
    if (!date) return 'Non spécifié';
    
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    
    if (isNaN(dateObj.getTime())) {
      return 'Date invalide';
    }
    
    return dateObj.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Afficher/masquer le mot de passe
  togglePasswordVisibility(field: 'current' | 'new' | 'confirm'): void {
    switch (field) {
      case 'current':
        this.showCurrentPassword = !this.showCurrentPassword;
        break;
      case 'new':
        this.showNewPassword = !this.showNewPassword;
        break;
      case 'confirm':
        this.showConfirmPassword = !this.showConfirmPassword;
        break;
    }
  }

  // Effacer les messages
  clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  // Obtenir le libellé du rôle
  getRoleDisplay(): string {
    const roleTranslations: { [key: string]: string } = {
      'ADMIN': 'Administrateur',
      'SUPER_ADMIN': 'Super Administrateur',
      'DGAP': 'Directeur Général Adjoint',
      'DSL': 'Directeur Service Logistique',
      'CE': 'Chargé d\'Exploitation',
      'USER': 'Utilisateur Standard',
      'SUPPORT': 'Support Technique'
    };
    
    return roleTranslations[this.profileData.roles] || this.profileData.roles;
  }

  // Obtenir le nom de la filiale
  getFilialeName(): string {
    if (!this.profileData.filiale) return 'Non assigné';
    
    // Chercher d'abord dans les filiales chargées
    const filiale = this.filiales.find(f => f.publicId === this.profileData.filiale);
    if (filiale) {
      return filiale.nom;
    }
    
    // Sinon utiliser le service
    return this.authService.getFilialeNameById(this.profileData.filiale);
  }

  // Obtenir les filiales pour le dropdown
  getFilialesForDropdown(): Array<{ value: string; label: string }> {
    const dropdownItems: Array<{ value: string; label: string }> = [
      { value: '', label: 'Sélectionner une filiale...' }
    ];
    
    this.filiales.forEach(filiale => {
      dropdownItems.push({
        value: filiale.nom, // Utiliser le nom pour l'API
        label: `${filiale.nom} (${filiale.code})`
      });
    });
    
    return dropdownItems;
  }

  // Vérifier si c'est un admin
  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  // Vérifier l'état du compte
  getAccountStatus(): string {
    return this.profileData.enable ? 'Actif' : 'Désactivé';
  }

  getAccountStatusClass(): string {
    return this.profileData.enable ? 'badge bg-success' : 'badge bg-danger';
  }

  // Vérifier si première connexion
  getPremiereConnexionStatus(): string {
    return this.profileData.premiereConnexion ? 'Oui' : 'Non';
  }

  // Méthode pour la couleur de l'avatar
  getAvatarColor(): string {
    const colors = [
      'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      'linear-gradient(135deg, #10b981 0%, #047857 100%)',
      'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
      'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
      'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)'
    ];
    
    const name = this.profileData.nom || 'User';
    const index = name.charCodeAt(0) % colors.length;
    return colors[index];
  }

  // Méthode pour obtenir la première lettre du nom
  getAvatarInitial(): string {
    const name = this.profileData.nom;
    if (name && name.length > 0) {
      return name.charAt(0).toUpperCase();
    }
    return 'U';
  }

  // ========== ACTIONS ==========

  // Rafraîchir les données
  refreshData(): void {
    this.loadUserProfile();
    this.loadFiliales();
  }

  // Rafraîchir les filiales
  refreshFiliales(): void {
    this.isLoadingFiliales = true;
    
    this.authService.refreshFilialesCache().pipe(
      finalize(() => this.isLoadingFiliales = false)
    ).subscribe({
      next: (filiales: Filiale[]) => {
        this.filiales = filiales;
        this.successMessage = '✅ Filiales rafraîchies avec succès';
        
        setTimeout(() => {
          this.successMessage = '';
        }, 3000);
      },
      error: (error: any) => {
        console.error('❌ Erreur rafraîchissement filiales:', error);
        
        if (error.status === 401) {
          this.handleAuthError('Session expirée');
        } else {
          this.errorMessage = '❌ Erreur lors du rafraîchissement des filiales';
          
          setTimeout(() => {
            this.errorMessage = '';
          }, 3000);
        }
      }
    });
  }

  // Aller au dashboard
  goToDashboard(): void {
    this.router.navigate(['/accueil/dashboard']);
  }

  // Déconnexion
  logout(): void {
    this.authService.logout();
  }

  // ========== DÉBOGUAGE ==========

  debugUserInfo(): void {
    console.log('=== DEBUG USER INFO ===');
    console.log('1. Profile Data:', this.profileData);
    console.log('2. Auth Service Current User:', this.authService.getCurrentUser());
    console.log('3. Is Authenticated:', this.authService.isAuthenticated());
    console.log('4. Is Admin:', this.authService.isAdmin());
    
    const token = this.authService.tokenService.getToken();
    console.log('5. Token présent:', !!token);
    console.log('6. Token expiré:', this.authService.tokenService.isTokenExpired());
    
    const user = this.authService.getCurrentUser();
    if (user) {
      console.log('7. Current User Info:', {
        id: user.id,
        publicId: user.publicId,
        nom: user.nom,
        username: user.username,
        roles: user.roles,
        filiale: user.filiale,
        premiereConnexion: user.premiereConnexion
      });
    }
    
    console.log('8. Filiales chargées:', this.filiales.length);
    console.log('9. Filiales:', this.filiales);
    console.log('=== FIN DEBUG ===');
  }

  // Tester la connexion au backend
  testBackendConnection(): void {
    this.isLoading = true;
    
    this.authService.testBackendConnection().pipe(
      finalize(() => this.isLoading = false)
    ).subscribe({
      next: (response: any) => {
        console.log('✅ Test connexion réussi:', response);
        this.successMessage = '✅ Backend accessible !';
        
        setTimeout(() => {
          this.successMessage = '';
        }, 3000);
      },
      error: (error: any) => {
        console.error('❌ Test connexion échoué:', error);
        this.errorMessage = '❌ Backend inaccessible';
        
        setTimeout(() => {
          this.errorMessage = '';
        }, 3000);
      }
    });
  }

  // Vérifier le statut du token
  checkTokenStatus(): void {
    const token = this.authService.tokenService.getToken();
    const isExpired = this.authService.tokenService.isTokenExpired();
    const expirationDate = this.authService.tokenService.getTokenExpiration();
    const expiresInMinutes = this.authService.tokenService.getTokenExpirationInMinutes();
    
    const status = {
      tokenPresent: !!token,
      tokenExpired: isExpired,
      expirationDate: expirationDate?.toLocaleString(),
      expiresInMinutes: expiresInMinutes,
      status: token ? (isExpired ? 'EXPIRED' : 'VALID') : 'MISSING'
    };
    
    console.log('Statut du token:', status);
    
    this.successMessage = `Token: ${status.status}`;
    if (expiresInMinutes > 0) {
      this.successMessage += ` (Expire dans ${expiresInMinutes} minutes)`;
    }
    
    setTimeout(() => this.successMessage = '', 5000);
  }

  // Obtenir les règles de validation du mot de passe
  getPasswordRules(): {
    length: boolean;
    lowercase: boolean;
    uppercase: boolean;
    digit: boolean;
  } {
    const password = this.passwordData.newPassword || '';
    return {
      length: password.length >= 6,
      lowercase: /[a-z]/.test(password),
      uppercase: /[A-Z]/.test(password),
      digit: /\d/.test(password)
    };
  }

  // Formater le rôle avec un badge coloré
  getRoleBadgeClass(): string {
    const role = this.profileData.roles?.toUpperCase() || '';
    switch (role) {
      case 'ADMIN':
        return 'badge bg-danger';
      case 'DGAP':
        return 'badge bg-warning text-dark';
      case 'DSL':
        return 'badge bg-primary';
      case 'CE':
        return 'badge bg-success';
      case 'SUPPORT':
        return 'badge bg-info text-dark';
      case 'USER':
        return 'badge bg-secondary';
      default:
        return 'badge bg-dark';
    }
  }

  // Afficher un résumé du profil
  getProfileSummary(): string {
    const nom = this.profileData.nom || 'Non spécifié';
    const role = this.getRoleDisplay();
    const filiale = this.getFilialeName();
  
    
    return `${nom} - ${role}${filiale !== 'Non assigné' ? ` (${filiale})` : ''}`;
  }

  // Vérifier si le profil peut être édité
  canEditProfile(): boolean {
   
    // Vérifier si l'utilisateur est authentifié et que les données sont chargées
    return this.authService.isAuthenticated() && this.profileData.id > 0;
  }

  // Afficher une notification de chargement
  showLoadingMessage(): string {
    if (this.isLoading) return 'Chargement du profil...';
    if (this.isSaving) return 'Sauvegarde en cours...';
    if (this.isChangingPassword) return 'Changement de mot de passe...';
    if (this.isLoadingFiliales) return 'Chargement des filiales...';
    return '';
  }

  // Vérifier les permissions
  hasPermission(permission: string): boolean {
    return this.authService.hasPermission(permission);
  }

  // Vérifier si l'utilisateur peut accéder au menu
  canAccessMenu(menu: string): boolean {
    return this.authService.canAccessMenu(menu);
  }

  // Obtenir le nom de l'utilisateur
  getUserName(): string {
    return this.authService.getUserName();
  }
}