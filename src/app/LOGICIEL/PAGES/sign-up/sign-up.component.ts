import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators, AbstractControl } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService, SignUpRequest, Filiale } from '../Auth/auth.service';
import { CommonModule } from '@angular/common';
import { finalize, takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { UserRoleResponse } from '../../Model/user';

@Component({
  selector: 'app-sign-up',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './sign-up.component.html',
  styleUrls: ['./sign-up.component.css']
})
export class SignUPComponent implements OnInit, OnDestroy {
  signUpForm: FormGroup;
  isLoading = false;
  errorMessage = '';
  successMessage = '';
  showPassword = false;
  showConfirmPassword = false;

  // Propriétés pour la gestion des utilisateurs
  users: UserRoleResponse[] = [];
  filteredUsers: UserRoleResponse[] = [];
  isLoadingUsers = false;
  searchTerm = '';
  editingUser: UserRoleResponse | null = null;

  // Propriétés pour les filiales
  filiales: Filiale[] = [];
  isLoadingFiliales = false;


  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pages: number[] = [];
  paginatedUsers: UserRoleResponse[] = [];
  itemsPerPageOptions: number[] = [5, 10, 25, 50, 100];

  // Propriété pour gérer l'affichage du modal
  showModal = false;

  roles = [
    { value: 'ADMIN', label: 'Administrateur' },
    { value: 'USER', label: 'Utilisateur Standard' },
    { value: 'DGAP', label: 'DGAP' },
    { value: 'DSL', label: 'DSL' },
    { value: 'CE', label: 'CE' },
    { value: 'SUPPORT', label: 'SUPPORT' }
  ];

  private destroy$ = new Subject<void>();
  private isInitialized = false;
  messageService: any;

  constructor(
    private fb: FormBuilder,
    public authService: AuthService,
    public router: Router,
    private route: ActivatedRoute
  ) {
    this.signUpForm = this.createForm();
  }

  ngOnInit(): void {
    console.log('🚀 SignUPComponent initialisé');
    this.initializeComponent();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private createForm(): FormGroup {
    return this.fb.group({
      nom: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100),
        this.noWhitespaceValidator
      ]],
      username: ['', [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(50),
        Validators.pattern('^[a-zA-Z0-9_]+$')
      ]],
      email: ['', [
        Validators.email,
        Validators.maxLength(100)
      ]],
      password: ['', [
        Validators.minLength(6),
        Validators.maxLength(100),
        Validators.pattern('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).*$')
      ]],
      confirmPassword: [''],
      filiale: [''],
      observation: ['', [Validators.maxLength(500)]],
      roles: ['USER', [Validators.required]],
      enable: [true]
    }, {
      validators: [this.passwordMatchValidator.bind(this), this.roleValidator.bind(this)]
    });
  }

  private initializeComponent(): void {
    if (this.isInitialized) return;

    console.log('🔍 Initialisation du composant SignUp...');

    // Vérifier d'abord si l'utilisateur est authentifié
    const isAuthenticated = this.authService.isAuthenticated();
    console.log('🔍 isAuthenticated():', isAuthenticated);

    if (!isAuthenticated) {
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

    // Vérifier le statut admin
    this.checkAdminStatus();

    // Si admin, charger les données
    if (this.isAdmin) {
      this.loadData();
    }

    // Écouter les changements d'état d'authentification
    this.authService.isAuthenticated$
      .pipe(takeUntil(this.destroy$))
      .subscribe((isAuthenticated: boolean) => {
        console.log('🔄 État d\'authentification changé:', isAuthenticated);
        this.checkAdminStatus();

        if (isAuthenticated && this.isAdmin) {
          this.loadData();
        } else if (!isAuthenticated) {
          this.errorMessage = 'Session expirée. Redirection...';
          setTimeout(() => {
            this.router.navigate(['/login']);
          }, 2000);
        }
      });

    this.isInitialized = true;
  }

  loadData(): void {
    console.log('📥 Chargement des données...');
    this.loadFiliales();
  }

  loadFiliales(): void {
    if (this.isLoadingFiliales) return;

    console.log('📥 Chargement des filiales...');
    this.isLoadingFiliales = true;

    this.authService.getAllFiliales()
      .pipe(
        finalize(() => {
          this.isLoadingFiliales = false;
        })
      )
      .subscribe({
        next: (filiales: Filiale[]) => {
          console.log(`✅ ${filiales.length} filiales chargées avec succès`);
          this.filiales = filiales || [];

          if (this.isAdmin) {
            this.loadUsers();
          }
        },
        error: (error: any) => {
          console.error('❌ Erreur lors du chargement des filiales:', error);
          this.errorMessage = `Erreur lors du chargement des filiales: ${error.message || 'Erreur serveur'}`;

          if (this.isAdmin) {
            this.loadUsers();
          }
        }
      });
  }

loadUsers(): void {
  if (this.isLoadingUsers) return;
  
  console.log('📥 Tentative de chargement des utilisateurs...');
  
  if (!this.authService.isAuthenticated() || !this.isAdmin) {
    console.log('❌ Accès non autorisé');
    return;
  }

  this.isLoadingUsers = true;
  this.errorMessage = '';
  
  this.authService.getAllUsers()
    .pipe(
      finalize(() => {
        this.isLoadingUsers = false;
      })
    )
    .subscribe({
      next: (users: UserRoleResponse[]) => {
        console.log(`✅ ${users.length} utilisateurs chargés avec succès`);
        this.users = users || [];
        this.filteredUsers = [...this.users];
        
        // Mettre à jour la pagination
        this.updatePagination();
        
        // Déboguer les utilisateurs chargés
        if (this.users.length > 0) {
          console.log('📋 Premier utilisateur:', {
            username: this.users[0].username,
            publicId: this.users[0].publicId,
            fullName: this.users[0].fullName
          });
        }
        
        // Vérifier que tous les utilisateurs ont un publicId valide
        const usersWithoutPublicId = this.users.filter(u => !u.publicId);
        if (usersWithoutPublicId.length > 0) {
          console.warn(`⚠️ ${usersWithoutPublicId.length} utilisateurs sans publicId:`, 
            usersWithoutPublicId.map(u => u.username));
        }
      },
      error: (error: any) => {
        console.error('❌ Erreur lors du chargement des utilisateurs:', error);
        this.handleApiError(error, 'Impossible de charger la liste des utilisateurs');
      }
    });
}

  private handleApiError(error: any, defaultMessage: string): void {
    console.error('API Error:', error);

    if (error.status === 401) {
      this.errorMessage = 'Session expirée. Veuillez vous reconnecter.';
      setTimeout(() => {
        this.router.navigate(['/login'], {
          queryParams: { returnUrl: this.router.url }
        });
      }, 2000);
    } else if (error.status === 403) {
      this.errorMessage = 'Accès refusé. Vous n\'avez pas les permissions nécessaires.';
    } else if (error.status === 0) {
      this.errorMessage = 'Impossible de joindre le serveur. Vérifiez votre connexion.';
    } else {
      this.errorMessage = `${defaultMessage}: ${error.message || 'Erreur serveur'}`;
    }
  }

  refreshFiliales(): void {
    console.log('🔄 Rafraîchissement des filiales...');
    this.authService.refreshFilialesCache()
      .subscribe({
        next: (filiales: Filiale[]) => {
          this.filiales = filiales;
          this.successMessage = '✅ Liste des filiales rafraîchie avec succès';
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error: any) => {
          console.error('❌ Erreur lors du rafraîchissement des filiales:', error);
          this.errorMessage = 'Erreur lors du rafraîchissement des filiales';
        }
      });
  }

  // ========== VALIDATEURS ==========

  noWhitespaceValidator(control: AbstractControl): { [key: string]: boolean } | null {
    if (!control.value) return null;
    const isWhitespace = (control.value || '').trim().length === 0;
    return !isWhitespace ? null : { 'whitespace': true };
  }

  passwordMatchValidator(form: FormGroup): { [key: string]: boolean } | null {
    const password = form.get('password')?.value;
    const confirmPassword = form.get('confirmPassword')?.value;

    // Le mot de passe n'est requis que pour la création, pas pour l'édition
    if (!this.editingUser && password && confirmPassword && password !== confirmPassword) {
      form.get('confirmPassword')?.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    }

    return null;
  }

  roleValidator(form: FormGroup): { [key: string]: boolean } | null {
    const role = form.get('roles')?.value;
    const validRoles = ['ADMIN', 'USER', 'DGAP', 'DSL', 'CE', 'SUPPORT'];

    if (role && !validRoles.includes(role)) {
      form.get('roles')?.setErrors({ invalidRole: true });
      return { invalidRole: true };
    }
    return null;
  }

  // ========== GETTERS ==========

  get isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  get f() {
    return this.signUpForm.controls;
  }

  get passwordRequirements() {
    const password = this.signUpForm.get('password')?.value || '';
    return {
      length: password.length >= 6,
      lowercase: /[a-z]/.test(password),
      uppercase: /[A-Z]/.test(password),
      digit: /\d/.test(password)
    };
  }

  get isFormValid(): boolean {
    return this.signUpForm.valid && this.isAdmin;
  }

  // ========== GESTION DES UTILISATEURS ==========

  checkAdminStatus(): void {
    if (!this.authService.isAuthenticated()) {
      this.errorMessage = '⚠️ Vous devez être connecté pour accéder à cette page.';
      return;
    }

    if (!this.isAdmin) {
      this.errorMessage = '⛔ Accès refusé. Seuls les administrateurs peuvent gérer les utilisateurs.';
    } else {
      this.errorMessage = '';
    }
  }

filterUsers(): void {
  if (!this.searchTerm.trim()) {
    this.filteredUsers = [...this.users];
  } else {
    const term = this.searchTerm.toLowerCase().trim();
    this.filteredUsers = this.users.filter((user: UserRoleResponse) => {
      const nomMatch = (user.fullName || user.fullName || '')?.toLowerCase().includes(term) || false;
      const usernameMatch = user.username?.toLowerCase().includes(term) || false;
      const emailMatch = (user.email || '')?.toLowerCase().includes(term) || false;
      const rolesMatch = user.roles?.toLowerCase().includes(term) || false;
      const filialeMatch = (user.filiale || '')?.toLowerCase().includes(term) || false;
      
      return nomMatch || usernameMatch || emailMatch || rolesMatch || filialeMatch;
    });
  }
  
  // Réinitialiser la pagination après filtrage
  this.currentPage = 1;
  this.updatePagination();
}

  // ========== GESTION DU MODAL ==========

  openModal(user?: UserRoleResponse): void {
    if (user) {
      this.editUser(user);
    } else {
      this.clearForm();
    }
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.clearForm();
  }

  caneditUserProfile(user: UserRoleResponse): boolean {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return false;
    return currentUser.publicId === user.publicId || this.authService.isAdmin();
  }

  editUser(user: UserRoleResponse): void {
    console.log('✏️ Édition de l\'utilisateur:', user.username);

    // Vérifier que le publicId (UUID) existe
    if (!user.publicId) {
      console.error('⚠️ Aucun publicId trouvé pour l\'utilisateur:', user);
      this.errorMessage = 'Impossible d\'éditer: identifiant UUID manquant';
      return;
    }

    // Vérifier que l'ID numérique existe
    if (!user.id) {
      console.error('⚠️ Aucun ID numérique trouvé pour l\'utilisateur:', user);
      this.errorMessage = 'Impossible d\'éditer: identifiant numérique manquant';
      return;
    }

    if (!this.canEditUserProfile(user)) {
      this.errorMessage = 'Vous n\'avez pas les droits pour modifier cet utilisateur';
      return;
    }

    this.editingUser = user;

    // Pré-remplir le formulaire
    this.signUpForm.patchValue({
      nom: user.fullName || user.fullName || '',
      username: user.username || '',
      email: user.email || '',
      roles: user.roles || 'USER',
      enable: user.enable !== undefined ? user.enable : true,
      filiale: user.filiale || '',
      observation: user.observation || '',
      password: '',
      confirmPassword: ''
    });

    // Pour l'édition, le mot de passe n'est pas requis
    this.signUpForm.get('password')?.clearValidators();
    this.signUpForm.get('confirmPassword')?.clearValidators();
    this.signUpForm.get('password')?.updateValueAndValidity();
    this.signUpForm.get('confirmPassword')?.updateValueAndValidity();

    // Ouvrir le modal
    this.showModal = true;

    console.log('✅ Formulaire pré-rempli avec:', {
      id: user.id,
      publicId: user.publicId,
      username: user.username
    });
  }


  // Ajouter cette méthode
  canEditUserProfile(user: UserRoleResponse): boolean {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return false;
    return currentUser.publicId === user.publicId || this.authService.isAdmin();
  }


  showError(arg0: string) {
    throw new Error('Method not implemented.');
  }

  toggleUserStatus(user: UserRoleResponse): void {
    const action = user.enable ? 'désactiver' : 'activer';
    const confirmation = confirm(`Êtes-vous sûr de vouloir ${action} l'utilisateur "${user.fullName || user.username}" ?`);

    if (!confirmation) {
      return;
    }

    this.isLoadingUsers = true;

    // CORRECTION : Utiliser publicId au lieu de id
    const userId = user.publicId || user.id.toString();

    this.authService.enableUser(userId)
      .pipe(finalize(() => {
        this.isLoadingUsers = false;
      }))
      .subscribe({
        next: (response) => {
          // Mettre à jour l'état local
          user.enable = !user.enable;
          this.successMessage = `Utilisateur "${user.fullName || user.username}" ${user.enable ? 'activé' : 'désactivé'} avec succès`;
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error: any) => {
          console.error('❌ Erreur lors du changement de statut:', error);
          this.errorMessage = error.message || 'Erreur lors du changement de statut';
        }
      });
  }

  desableUser(user: UserRoleResponse): void {
    const currentUser = this.authService.getCurrentUser();

    // CORRECTION : Comparer les publicId
    if (user.publicId === currentUser?.publicId) {
      this.errorMessage = 'Vous ne pouvez pas supprimer votre propre compte';
      return;
    }

    const confirmation = confirm(`Êtes-vous sûr de vouloir désactiver "${user.fullName || user.username}" ?`);

    if (!confirmation) {
      return;
    }

    this.isLoadingUsers = true;

    // CORRECTION : Utiliser publicId
    const userId = user.publicId || user.id.toString();

    this.authService.desableUser(userId)
      .pipe(finalize(() => {
        this.isLoadingUsers = false;
      }))
      .subscribe({
        next: () => {
          // Mettre à jour les listes
          this.users = this.users.filter((u: UserRoleResponse) =>
            (u.publicId || u.id.toString()) !== userId
          );
          this.filteredUsers = this.filteredUsers.filter((u: UserRoleResponse) =>
            (u.publicId || u.id.toString()) !== userId
          );
          this.successMessage = `Utilisateur "${user.fullName || user.username}" supprimé avec succès`;
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error: any) => {
          console.error('❌ Erreur lors de la suppression:', error);
          this.errorMessage = error.message || 'Erreur lors de la suppression';
        }
      });
  }
  exportUsers(): void {
    if (this.filteredUsers.length === 0) {
      this.errorMessage = 'Aucun utilisateur à exporter';
      return;
    }

    const headers = ['Nom', 'Username', 'Email', 'Rôle', 'Filiale', 'Statut'];
    const csvContent = [
      headers.join(','),
      ...this.filteredUsers.map((user: UserRoleResponse) => [
        `"${user.fullName || ''}"`,
        `"${user.username || ''}"`,
        `"${user.email || ''}"`,
        `"${user.roles || ''}"`,
        `"${user.filiale || ''}"`,
        user.enable ? 'Activé' : 'Désactivé'
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `utilisateurs_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }



  deleteUserFromDatabase(user: UserRoleResponse): void {
    // Vérifier que l'utilisateur a un publicId
    if (!user.publicId) {
      this.errorMessage = 'Impossible de supprimer: identifiant UUID manquant';
      return;
    }

    // Vérifier que ce n'est pas l'utilisateur courant
    const currentUser = this.authService.getCurrentUser();
    if (user.publicId === currentUser?.publicId) {
      this.errorMessage = 'Vous ne pouvez pas supprimer votre propre compte';
      return;
    }

    // Demander confirmation avec un message très clair
    const confirmation = confirm(
      `⚠️⚠️⚠️ SUPPRESSION DÉFINITIVE DE LA BASE DE DONNÉES ⚠️⚠️⚠️\n\n` +
      `Êtes-vous absolument sûr de vouloir supprimer définitivement l'utilisateur "${user.fullName || user.username}" ?\n\n` +
      `Cette action va :\n` +
      `✅ SUPPRIMER COMPLÈTEMENT l'utilisateur de la base de données\n` +
      `✅ SUPPRIMER toutes ses données associées\n` +
      `❌ Cette opération est IRRÉVERSIBLE\n\n` +
      `Voulez-vous continuer ?`
    );

    if (!confirmation) {
      return;
    }

    // Double confirmation pour les cas critiques
    const secondConfirmation = confirm(
      `CONFIRMATION FINALE - ACTION IRRÉVERSIBLE\n\n` +
      `Vous êtes sur le point de supprimer DÉFINITIVEMENT de la base de données :\n` +
      `👤 ${user.fullName || user.username} (${user.email || 'sans email'})\n` +
      `🔑 Rôle: ${user.roles}\n` +
      `🏢 Filiale: ${user.filiale || 'Non assignée'}\n\n` +
      `Cette action va SUPPRIMER TOUTES LES DONNÉES associées à cet utilisateur.\n` +
      `Elle ne peut PAS être annulée.\n\n` +
      `Confirmez-vous la suppression définitive ?`
    );

    if (!secondConfirmation) {
      return;
    }

    this.isLoadingUsers = true;
    this.errorMessage = '';

    // Utiliser le publicId pour la suppression
    const userId = user.publicId;

    console.log('🗑️ Suppression définitive de la base de données pour l\'utilisateur:', {
      username: user.username,
      publicId: userId,
      fullName: user.fullName,
      email: user.email,
      role: user.roles
    });

    this.authService.deleteUserFromDatabase(userId)
      .pipe(finalize(() => {
        this.isLoadingUsers = false;
      }))
      .subscribe({
        next: (response) => {
          console.log('✅ Utilisateur supprimé définitivement de la base de données:', response);

          // Mettre à jour les listes locales
          this.users = this.users.filter((u: UserRoleResponse) => u.publicId !== userId);
          this.filteredUsers = this.filteredUsers.filter((u: UserRoleResponse) => u.publicId !== userId);

          this.successMessage = `✅ Utilisateur "${user.fullName || user.username}" supprimé définitivement de la base de données avec succès`;

          // Fermer le modal si l'utilisateur supprimé était en cours d'édition
          if (this.editingUser?.publicId === userId) {
            this.closeModal();
          }

          setTimeout(() => this.successMessage = '', 5000);
        },
        error: (error: any) => {
          console.error('❌ Erreur lors de la suppression définitive de la base de données:', error);

          // Messages d'erreur spécifiques
          if (error.status === 409) {
            this.errorMessage = '❌ Impossible de supprimer: cet utilisateur a des données associées (prestations, historiques, etc.) qui empêchent la suppression. Veuillez d\'abord supprimer ses données associées.';
          } else if (error.status === 403) {
            this.errorMessage = '❌ Accès refusé: vous n\'avez pas les permissions pour supprimer définitivement des utilisateurs';
          } else if (error.status === 404) {
            this.errorMessage = '❌ Utilisateur non trouvé dans la base de données (peut-être déjà supprimé)';

            // Rafraîchir la liste si l'utilisateur n'existe plus
            setTimeout(() => this.loadUsers(), 2000);
          } else if (error.status === 400) {
            this.errorMessage = `❌ Requête invalide: ${error.message}`;
          } else {
            this.errorMessage = error.message || '❌ Erreur lors de la suppression définitive de la base de données';
          }

          setTimeout(() => this.errorMessage = '', 7000); // Message plus long pour les erreurs critiques
        }
      });
  }
  // ========== FORMULAIRE ==========

  togglePasswordVisibility(field: 'password' | 'confirmPassword'): void {
    if (field === 'password') {
      this.showPassword = !this.showPassword;
    } else {
      this.showConfirmPassword = !this.showConfirmPassword;
    }
  }

  validateFormData(formValue: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Validation du nom
    if (!formValue.nom || formValue.nom.trim() === '') {
      errors.push('Le nom est obligatoire');
    } else if (formValue.nom.trim().length < 2) {
      errors.push('Le nom doit contenir au moins 2 caractères');
    }

    // Validation du username
    if (!formValue.username || formValue.username.trim() === '') {
      errors.push('Le nom d\'utilisateur est obligatoire');
    } else if (!/^[a-zA-Z0-9_]+$/.test(formValue.username)) {
      errors.push('Le nom d\'utilisateur ne peut contenir que des lettres, chiffres et underscores');
    }

    // Validation du rôle
    if (!formValue.roles || formValue.roles.trim() === '') {
      errors.push('Le rôle est obligatoire');
    }

    // Validation du mot de passe (uniquement pour la création, et seulement s'il est fourni)
    if (!this.editingUser && formValue.password) {
      if (formValue.password.length < 6) {
        errors.push('Le mot de passe doit contenir au moins 6 caractères');
      } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(formValue.password)) {
        errors.push('Le mot de passe doit contenir au moins une minuscule, une majuscule et un chiffre');
      }

      if (formValue.password !== formValue.confirmPassword) {
        errors.push('Les mots de passe ne correspondent pas');
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  prepareSignUpData(formValue: any): SignUpRequest {
    const data: SignUpRequest = {
      nom: formValue.nom.trim(),
      username: formValue.username.trim(),
      roles: formValue.roles.trim(),
      enable: formValue.enable,
      password: ''
    };

    // Ajouter le mot de passe seulement s'il est fourni (pour création ou modification)
    if (formValue.password && formValue.password.trim()) {
      data.password = formValue.password;
      if (formValue.confirmPassword) {
        data.confirmPassword = formValue.confirmPassword;
      }
    }

    // Ajouter les champs optionnels s'ils existent
    if (formValue.email && formValue.email.trim()) {
      data.email = formValue.email.trim();
    }

    if (formValue.filiale && formValue.filiale.trim()) {
      data.filiale = formValue.filiale.trim();
    }

    if (formValue.observation && formValue.observation.trim()) {
      data.observation = formValue.observation.trim();
    }

    return data;
  }


  onSubmit(): void {
    console.log('📤 Soumission du formulaire...');

    this.errorMessage = '';
    this.successMessage = '';

    if (this.signUpForm.invalid) {
      this.markFormGroupTouched(this.signUpForm);
      this.errorMessage = 'Veuillez corriger les erreurs dans le formulaire.';
      return;
    }

    const formValue = this.signUpForm.value;

    const validation = this.validateFormData(formValue);
    if (!validation.valid) {
      this.errorMessage = validation.errors.join(', ');
      return;
    }

    if (!this.isAdmin) {
      this.errorMessage = 'Seuls les administrateurs peuvent créer ou modifier des utilisateurs.';
      return;
    }

    this.isLoading = true;

    const signUpData = this.prepareSignUpData(formValue);

    console.log('📤 Données préparées pour envoi:', {
      nom: signUpData.nom,
      username: signUpData.username,
      email: signUpData.email || 'Non fourni',
      filiale: signUpData.filiale || 'Non assigné',
      roles: signUpData.roles,
      enable: signUpData.enable,
      password: signUpData.password ? '********' : 'Non modifié'
    });

    if (this.editingUser) {
      // Vérifier que tous les identifiants sont présents
      if (!this.editingUser.publicId) {
        this.errorMessage = 'Erreur: Identifiant UUID utilisateur manquant';
        this.isLoading = false;
        return;
      }

      if (!this.editingUser.id) {
        this.errorMessage = 'Erreur: Identifiant numérique utilisateur manquant';
        this.isLoading = false;
        return;
      }

      console.log('🔑 Modification avec:', {
        publicId: this.editingUser.publicId,
        id: this.editingUser.id
      });

      // Créer un objet avec TOUS les champs requis
      const completeUserData = {
        ...signUpData,
        id: this.editingUser.id,  // Ajouter l'ID numérique
        publicId: this.editingUser.publicId  // Ajouter l'UUID
      };

      this.authService.updateUser(completeUserData, this.editingUser.publicId)
        .pipe(finalize(() => {
          this.isLoading = false;
          console.log('✅ Opération terminée');
        }))
        .subscribe({
          next: (response: any) => {
            console.log('✅ Utilisateur mis à jour avec succès:', response);

            this.successMessage = `✅ Utilisateur "${signUpData.username}" mis à jour avec succès !`;

            this.closeModal();
            this.loadUsers();

            setTimeout(() => {
              this.successMessage = '';
            }, 5000);
          },
          error: (error: any) => {
            console.error('❌ Erreur mise à jour utilisateur:', error);
            this.handleApiError(error, 'Erreur lors de la mise à jour de l\'utilisateur');
          }
        });
    } else {
      this.authService.signUp(signUpData)
        .pipe(finalize(() => {
          this.isLoading = false;
          console.log('✅ Opération terminée');
        }))
        .subscribe({
          next: (response: any) => {
            console.log('✅ Utilisateur créé avec succès:', response);

            this.successMessage = `✅ Utilisateur "${signUpData.username}" créé avec succès !`;

            this.closeModal();
            this.loadUsers();

            setTimeout(() => {
              this.successMessage = '';
            }, 5000);
          },
          error: (error: any) => {
            console.error('❌ Erreur création utilisateur:', error);
            this.handleApiError(error, 'Erreur lors de la création de l\'utilisateur');
          }
        });
    }
  }


  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();

      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  // ========== UTILITAIRES ==========

  clearForm(): void {
    console.log('🧹 Réinitialisation du formulaire');
    this.editingUser = null;

    this.signUpForm.reset({
      roles: 'USER',
      enable: true,
      filiale: ''
    });

    // Pour la création, remettre les validateurs de mot de passe
    this.signUpForm.get('password')?.setValidators([
      Validators.minLength(6),
      Validators.maxLength(100),
      Validators.pattern('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).*$')
    ]);
    this.signUpForm.get('confirmPassword')?.setValidators([]);
    this.signUpForm.get('password')?.updateValueAndValidity();
    this.signUpForm.get('confirmPassword')?.updateValueAndValidity();

    this.errorMessage = '';
    this.successMessage = '';
  }

  debugAuth(): void {
    console.log('=== DÉBOGUAGE SIGNUP COMPONENT ===');

    console.log('1. État auth:');
    console.log('   - isAuthenticated():', this.authService.isAuthenticated());
    console.log('   - getCurrentUser():', this.authService.getCurrentUser());
    console.log('   - isAdmin():', this.isAdmin);

    console.log('2. Formulaire:');
    console.log('   - Valide:', this.signUpForm.valid);
    console.log('   - Édition en cours:', this.editingUser?.username || 'Aucune');

    console.log('3. Données:');
    console.log('   - Filiales chargées:', this.filiales.length);
    console.log('   - Utilisateurs chargés:', this.users.length);
    console.log('   - Utilisateurs filtrés:', this.filteredUsers.length);

    console.log('=== FIN DÉBOGUAGE ===');
  }

  testConnection(): void {
    console.log('🧪 Test de connexion au backend...');

    this.isLoading = true;
    this.authService.testBackendConnection()
      .pipe(finalize(() => {
        this.isLoading = false;
      }))
      .subscribe({
        next: (response: any) => {
          console.log('✅ Backend accessible:', response);
          this.successMessage = '✅ Backend accessible !';
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error: any) => {
          console.error('❌ Backend inaccessible:', error);
          this.errorMessage = '❌ Backend inaccessible. Vérifiez que le serveur est démarré.';
        }
      });
  }

  // Exemple d'utilisation dans un composant
  initializeUserPassword(userId: string): void {
    this.authService.initializePassword(userId).subscribe({
      next: (response) => {
        console.log('✅ Mot de passe initialisé:', response);
        this.messageService.success('Mot de passe initialisé avec succès');
        // Afficher un message à l'utilisateur
      },
      error: (error) => {
        console.error('❌ Erreur:', error);
        this.messageService.error(error.message || 'Erreur lors de l\'initialisation');
      }
    });
  }
  initializeWithConfirmation(user: UserRoleResponse): void {
    const confirmMessage = `Êtes-vous sûr de vouloir réinitialiser le mot de passe de ${user.fullName || user.username} ?`;

    if (confirm(confirmMessage)) {
      this.authService.initializePassword(user.publicId).subscribe({
        next: (response) => {
          alert('Mot de passe réinitialisé avec succès');
          // Rafraîchir la liste ou mettre à jour l'utilisateur
        },
        error: (error) => {
          alert(error.message);
        }
      });
    }
  }



  // Dans sign-up.component.ts, ajoutez ces méthodes

  /**
   * Met à jour la pagination après filtrage ou changement de page
   */
  updatePagination(): void {
    // Calculer le nombre total de pages
    this.totalPages = Math.ceil(this.filteredUsers.length / this.itemsPerPage);

    // S'assurer que la page courante est valide
    if (this.currentPage < 1) this.currentPage = 1;
    if (this.currentPage > this.totalPages && this.totalPages > 0) {
      this.currentPage = this.totalPages;
    }

    // Générer la liste des pages pour l'affichage
    this.generatePagesArray();

    // Mettre à jour les utilisateurs paginés
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = Math.min(startIndex + this.itemsPerPage, this.filteredUsers.length);
    this.paginatedUsers = this.filteredUsers.slice(startIndex, endIndex);
  }

  /**
   * Génère un tableau de pages pour la navigation
   */
  generatePagesArray(): void {
    const maxVisiblePages = 5; // Nombre maximum de pages visibles
    const pages: number[] = [];

    if (this.totalPages <= maxVisiblePages) {
      // Si peu de pages, afficher toutes
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Sinon, afficher avec des ellipses
      const startPage = Math.max(1, this.currentPage - 2);
      const endPage = Math.min(this.totalPages, startPage + maxVisiblePages - 1);

      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }
    }

    this.pages = pages;
  }

  /**
   * Change la page courante
   */
  changePage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  /**
   * Change le nombre d'éléments par page
   */
  changeItemsPerPage(event: any): void {
    this.itemsPerPage = Number(event.target.value);
    this.currentPage = 1; // Revenir à la première page
    this.updatePagination();
  }

  /**
   * Va à la première page
   */
  goToFirstPage(): void {
    this.changePage(1);
  }

  /**
   * Va à la dernière page
   */
  goToLastPage(): void {
    this.changePage(this.totalPages);
  }

  /**
   * Va à la page précédente
   */
  goToPreviousPage(): void {
    this.changePage(this.currentPage - 1);
  }

  /**
   * Va à la page suivante
   */
  goToNextPage(): void {
    this.changePage(this.currentPage + 1);
  }

  /**
 * Retourne l'index de début pour l'affichage
 */
getStartIndex(): number {
  return (this.currentPage - 1) * this.itemsPerPage + 1;
}

/**
 * Retourne l'index de fin pour l'affichage
 */
getEndIndex(): number {
  return Math.min(this.currentPage * this.itemsPerPage, this.filteredUsers.length);
}



/**
 * Imprime le tableau des utilisateurs
 */
printUsers(): void {
  // Créer une nouvelle fenêtre pour l'impression
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Veuillez autoriser les pop-ups pour imprimer');
    return;
  }

  // Récupérer les informations de l'utilisateur connecté
  const currentUser = this.authService.getCurrentUser();
  const currentDate = new Date().toLocaleDateString('fr-FR');
  const currentTime = new Date().toLocaleTimeString('fr-FR');

  // Générer le contenu HTML pour l'impression
  const printContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Liste des utilisateurs</title>
      <meta charset="UTF-8">
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 20px;
          color: #333;
        }
        .header {
          text-align: center;
          margin-bottom: 30px;
          padding-bottom: 20px;
          border-bottom: 2px solid #0d6efd;
        }
        .header h1 {
          color: #0d6efd;
          margin-bottom: 5px;
        }
        .header .subtitle {
          color: #6c757d;
          font-size: 14px;
        }
        .info-bar {
          display: flex;
          justify-content: space-between;
          margin-bottom: 20px;
          padding: 10px;
          background-color: #f8f9fa;
          border-radius: 5px;
          font-size: 14px;
        }
        .info-bar .badge {
          background-color: #0d6efd;
          color: white;
          padding: 3px 8px;
          border-radius: 3px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
          font-size: 14px;
        }
        th {
          background-color: #0d6efd;
          color: white;
          padding: 10px;
          text-align: left;
          font-weight: bold;
        }
        td {
          padding: 8px 10px;
          border-bottom: 1px solid #dee2e6;
        }
        tr:nth-child(even) {
          background-color: #f8f9fa;
        }
        .status-badge {
          padding: 3px 8px;
          border-radius: 3px;
          font-size: 12px;
          font-weight: bold;
        }
        .status-active {
          background-color: #d4edda;
          color: #155724;
          border: 1px solid #c3e6cb;
        }
        .status-inactive {
          background-color: #f8d7da;
          color: #721c24;
          border: 1px solid #f5c6cb;
        }
        .role-badge {
          padding: 3px 8px;
          border-radius: 3px;
          font-size: 12px;
          font-weight: bold;
        }
        .role-ADMIN { background-color: #dc3545; color: white; }
        .role-USER { background-color: #007bff; color: white; }
        .role-DGAP { background-color: #ffc107; color: #212529; }
        .role-DSL { background-color: #28a745; color: white; }
        .role-CE { background-color: #17a2b8; color: white; }
        .role-SUPPORT { background-color: #6c757d; color: white; }
        .footer {
          margin-top: 30px;
          padding-top: 20px;
          border-top: 1px solid #dee2e6;
          font-size: 12px;
          color: #6c757d;
          text-align: center;
        }
        .stats {
          display: flex;
          justify-content: space-around;
          margin-bottom: 20px;
          padding: 15px;
          background-color: #e9ecef;
          border-radius: 5px;
        }
        .stats-item {
          text-align: center;
        }
        .stats-value {
          font-size: 24px;
          font-weight: bold;
          color: #0d6efd;
        }
        .stats-label {
          font-size: 12px;
          color: #6c757d;
        }
        @media print {
          body { margin: 0; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>📋 Liste des Utilisateurs</h1>
        <div class="subtitle">Gestion des utilisateurs du système</div>
      </div>
      
      <div class="info-bar">
        <div><strong>Imprimé par :</strong> ${currentUser?.fullName || currentUser?.username || 'N/A'}</div>
        <div><strong>Date :</strong> ${currentDate} à ${currentTime}</div>
        <div><strong>Total :</strong> <span class="badge">${this.filteredUsers.length} utilisateurs</span></div>
      </div>

      <div class="stats">
        <div class="stats-item">
          <div class="stats-value">${this.filteredUsers.length}</div>
          <div class="stats-label">Total</div>
        </div>
        <div class="stats-item">
          <div class="stats-value">${this.filteredUsers.filter(u => u.enable).length}</div>
          <div class="stats-label">Actifs</div>
        </div>
        <div class="stats-item">
          <div class="stats-value">${this.filteredUsers.filter(u => !u.enable).length}</div>
          <div class="stats-label">Inactifs</div>
        </div>
        <div class="stats-item">
          <div class="stats-value">${this.getUniqueRolesCount()}</div>
          <div class="stats-label">Rôles</div>
        </div>
        <div class="stats-item">
          <div class="stats-value">${this.getUniqueFilialesCount()}</div>
          <div class="stats-label">Filiales</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Nom complet</th>
            <th>Nom d'utilisateur</th>
            <th>Rôle</th>
            <th>Filiale</th>
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          ${this.generatePrintRows()}
        </tbody>
      </table>

      <div class="footer">
        <p>Document généré automatiquement - Système de Gestion des Utilisateurs</p>
        <p>Confidentialité : Ce document contient des informations personnelles. Manipuler avec précaution.</p>
      </div>

      <div class="no-print" style="text-align: center; margin-top: 20px;">
        <button onclick="window.print()" style="padding: 10px 20px; background-color: #0d6efd; color: white; border: none; border-radius: 5px; cursor: pointer;">
          🖨️ Imprimer
        </button>
        <button onclick="window.close()" style="padding: 10px 20px; background-color: #6c757d; color: white; border: none; border-radius: 5px; cursor: pointer; margin-left: 10px;">
          ❌ Fermer
        </button>
      </div>

      <script>
        // Auto-print option (décommentez si vous voulez lancer l'impression automatiquement)
        // window.onload = function() { window.print(); }
      </script>
    </body>
    </html>
  `;

  // Écrire le contenu dans la nouvelle fenêtre
  printWindow.document.write(printContent);
  printWindow.document.close();
}

/**
 * Génère les lignes du tableau pour l'impression
 */
private generatePrintRows(): string {
  let rows = '';
  this.filteredUsers.forEach((user, index) => {
    const roleClass = this.getRoleClassForPrint(user.roles);
    rows += `
      <tr>
        <td>${index + 1}</td>
        <td><strong>${user.fullName || 'N/A'}</strong></td>
        <td>${user.username || 'N/A'}</td>
        <td><span class="role-badge ${roleClass}">${user.roles || 'N/A'}</span></td>
        <td>${user.filiale || 'Non assigné'}</td>
        <td><span class="status-badge ${user.enable ? 'status-active' : 'status-inactive'}">
          ${user.enable ? '✓ Actif' : '✗ Inactif'}
        </span></td>
      </tr>
    `;
  });
  return rows;
}

/**
 * Retourne la classe CSS pour le rôle dans l'impression
 */
private getRoleClassForPrint(role: string): string {
  const roleMap: { [key: string]: string } = {
    'ADMIN': 'role-ADMIN',
    'USER': 'role-USER',
    'DGAP': 'role-DGAP',
    'DSL': 'role-DSL',
    'CE': 'role-CE',
    'SUPPORT': 'role-SUPPORT'
  };
  return roleMap[role] || 'role-USER';
}

/**
 * Retourne le nombre de rôles uniques dans la liste filtrée
 */
getUniqueRolesCount(): number {
  const roles = new Set(this.filteredUsers.map(u => u.roles));
  return roles.size;
}

/**
 * Retourne le nombre de filiales uniques dans la liste filtrée
 */
getUniqueFilialesCount(): number {
  const filiales = new Set(this.filteredUsers.map(u => u.filiale).filter(f => f));
  return filiales.size;
}

/**
 * Version simplifiée d'impression avec impression immédiate
 */
printUsersSimple(): void {
  const printContent = document.createElement('div');
  
  // Créer le contenu à imprimer
  let tableHTML = `
    <style>
      body { font-family: Arial, sans-serif; margin: 20px; }
      h1 { color: #0d6efd; text-align: center; }
      table { width: 100%; border-collapse: collapse; margin-top: 20px; }
      th { background-color: #0d6efd; color: white; padding: 10px; text-align: left; }
      td { padding: 8px 10px; border-bottom: 1px solid #ddd; }
      tr:nth-child(even) { background-color: #f2f2f2; }
      .status-active { color: green; font-weight: bold; }
      .status-inactive { color: red; font-weight: bold; }
      .footer { margin-top: 30px; text-align: center; font-size: 12px; color: gray; }
    </style>
    <h1>📋 Liste des Utilisateurs</h1>
    <p>Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
    <p>Total: ${this.filteredUsers.length} utilisateurs</p>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Nom</th>
          <th>Username</th>
          <th>Rôle</th>
          <th>Filiale</th>
          <th>Statut</th>
        </tr>
      </thead>
      <tbody>
  `;

  this.filteredUsers.forEach((user, index) => {
    tableHTML += `
      <tr>
        <td>${index + 1}</td>
        <td>${user.fullName || 'N/A'}</td>
        <td>${user.username || 'N/A'}</td>
        <td>${user.roles || 'N/A'}</td>
        <td>${user.filiale || '-'}</td>
        <td class="${user.enable ? 'status-active' : 'status-inactive'}">
          ${user.enable ? 'Actif' : 'Inactif'}
        </td>
      </tr>
    `;
  });

  tableHTML += `
      </tbody>
    </table>
    <div class="footer">
      <p>Document imprimé depuis l'application de gestion des utilisateurs</p>
    </div>
  `;

  // Ouvrir une nouvelle fenêtre et imprimer
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(tableHTML);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  } else {
    alert('Veuillez autoriser les pop-ups pour imprimer');
  }
}

/**
 * Export PDF (simulation d'impression)
 */
exportToPDF(): void {
  // Cette fonction utilise l'impression avec les options PDF du navigateur
  this.printUsers();
}
}