import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { LoginDTO } from '../../../Model/user';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../auth.service';
import { take } from 'rxjs/operators';
import { ErrorHandlerService } from '../../../Service/error-handler.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup = new FormGroup({});
  loading = false;
  submitted = false;
  errorMessage = '';
  showPassword = false;
  returnUrl = '';

  formConfig = {
    usernameMinLength: 3,
    passwordMinLength: 6,
    usernameMaxLength: 50,
    passwordMaxLength: 100
  };

  constructor(
    private formBuilder: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private errorHandler: ErrorHandlerService  // Injection du service d'erreur
  ) {}

  ngOnInit(): void {
    this.initLoginForm();
    this.initReturnUrl();
    this.redirectIfAlreadyLoggedIn();
    
    // Écouter les changements sur le champ username pour nettoyer les erreurs
    this.loginForm.get('username')?.valueChanges.subscribe(() => {
      this.clearUsernameWhitespaceError();
    });
  }

  private initLoginForm(): void {
    this.loginForm = this.formBuilder.group({
      username: ['', [
        Validators.required,
        Validators.minLength(this.formConfig.usernameMinLength),
        Validators.maxLength(this.formConfig.usernameMaxLength),
        Validators.pattern(/^[a-zA-Z0-9._-]+$/) // Uniquement lettres, chiffres, points, tirets et underscores
      ]],
      password: ['', [
        Validators.required,
        Validators.minLength(this.formConfig.passwordMinLength),
        Validators.maxLength(this.formConfig.passwordMaxLength)
      ]],
      rememberMe: [false]
    });
  }

  private initReturnUrl(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/accueil/dashboard';
  }

  private redirectIfAlreadyLoggedIn(): void {
    const currentUser = this.authService.currentUser$;
    if (currentUser) {
      console.log('Utilisateur déjà connecté, redirection vers:', this.returnUrl);
      this.router.navigateByUrl(this.returnUrl);
    }
  }

  get f() { return this.loginForm.controls; }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }
  

  // Méthode pour obtenir le message d'erreur du champ username
  getUsernameErrorMessage(): string {
    const usernameControl = this.loginForm.get('username');
    
    if (usernameControl?.hasError('required')) {
      return 'Nom d\'utilisateur requis';
    }
    
    if (usernameControl?.hasError('minlength')) {
      return `Le nom d'utilisateur doit contenir au moins ${this.formConfig.usernameMinLength} caractères`;
    }
    
    if (usernameControl?.hasError('maxlength')) {
      return `Le nom d'utilisateur ne peut pas dépasser ${this.formConfig.usernameMaxLength} caractères`;
    }
    
    if (usernameControl?.hasError('pattern')) {
      return 'Caractères non valides. Utilisez uniquement des lettres, chiffres, points, tirets ou underscores';
    }
    
    if (usernameControl?.value?.startsWith(' ') || usernameControl?.value?.endsWith(' ')) {
      return 'Le nom d\'utilisateur ne doit pas commencer ou finir par des espaces';
    }
    
    return '';
  }

  // Méthode pour obtenir le message d'erreur du champ password
  getPasswordErrorMessage(): string {
    const passwordControl = this.loginForm.get('password');
    
    if (passwordControl?.hasError('required')) {
      return 'Mot de passe requis';
    }
    
    if (passwordControl?.hasError('minlength')) {
      return `Le mot de passe doit contenir au moins ${this.formConfig.passwordMinLength} caractères`;
    }
    
    if (passwordControl?.hasError('maxlength')) {
      return `Le mot de passe ne peut pas dépasser ${this.formConfig.passwordMaxLength} caractères`;
    }
    
    return '';
  }

  // Nettoyer l'erreur d'espacement quand l'utilisateur corrige
  private clearUsernameWhitespaceError(): void {
    const usernameControl = this.loginForm.get('username');
    if (usernameControl?.value && !usernameControl.value.startsWith(' ') && !usernameControl.value.endsWith(' ')) {
      // L'utilisateur a corrigé les espaces
    }
  }

  // Valider et nettoyer le nom d'utilisateur
  private validateAndSanitizeUsername(username: string): string {
    // Supprimer les espaces au début et à la fin
    let sanitizedUsername = username.trim();
    
    // Remplacer les espaces multiples par un seul underscore
    sanitizedUsername = sanitizedUsername.replace(/\s+/g, '_');
    
    // Supprimer les caractères spéciaux non autorisés
    sanitizedUsername = sanitizedUsername.replace(/[^a-zA-Z0-9._-]/g, '');
    
    return sanitizedUsername;
  }

  onSubmit(): void {
    this.submitted = true;
    this.errorMessage = '';

    // Nettoyer le nom d'utilisateur avant validation
    const usernameValue = this.f['username'].value;
    if (usernameValue) {
      const sanitizedUsername = this.validateAndSanitizeUsername(usernameValue);
      this.loginForm.patchValue({ username: sanitizedUsername }, { emitEvent: false });
    }

    if (this.loginForm.invalid) {
      Object.keys(this.loginForm.controls).forEach(key => {
        this.loginForm.get(key)?.markAsTouched();
      });
      
      // Récupérer toutes les erreurs de validation
      const validationErrors = this.getValidationErrors();
      
      // Utiliser le service d'erreur pour afficher les erreurs de validation
      if (validationErrors.length > 0) {
        this.errorHandler.showValidationError(validationErrors);
      } else {
        // Message d'erreur personnalisé pour les espaces dans le nom d'utilisateur
        if (this.f['username'].value?.includes(' ')) {
          this.errorHandler.showValidationError([{
            field: 'username',
            message: 'Le nom d\'utilisateur ne doit pas contenir d\'espaces'
          }]);
        }
      }
      return;
    }

    this.loading = true;

    const loginDTO: LoginDTO = {
      username: this.f['username'].value,
      password: this.f['password'].value
    };

    this.authService.login(loginDTO)
      .pipe(take(1))
      .subscribe({
        next: (user) => {
          this.loading = false;
          console.log('Login réussi, utilisateur:', user);
          this.errorHandler.showSuccess('Connexion réussie !', 'Bienvenue');
          this.router.navigateByUrl(this.returnUrl);
        },
        error: (error: HttpErrorResponse) => {
          this.loading = false;
          this.handleLoginErrorWithService(error);
          this.loginForm.get('password')?.reset();
        }
      });
  }

  /**
   * Récupère toutes les erreurs de validation du formulaire
   */
  private getValidationErrors(): any[] {
    const errors: any[] = [];
    
    Object.keys(this.loginForm.controls).forEach(key => {
      const control = this.loginForm.get(key);
      const controlErrors = control?.errors;
      
      if (controlErrors) {
        if (key === 'username') {
          if (controlErrors['required']) {
            errors.push({
              field: 'Nom d\'utilisateur',
              message: 'Le nom d\'utilisateur est requis'
            });
          } else if (controlErrors['minlength']) {
            errors.push({
              field: 'Nom d\'utilisateur',
              message: `Minimum ${this.formConfig.usernameMinLength} caractères requis`
            });
          } else if (controlErrors['maxlength']) {
            errors.push({
              field: 'Nom d\'utilisateur',
              message: `Maximum ${this.formConfig.usernameMaxLength} caractères autorisés`
            });
          } else if (controlErrors['pattern']) {
            errors.push({
              field: 'Nom d\'utilisateur',
              message: 'Caractères non valides (lettres, chiffres, . _ - uniquement)'
            });
          }
        } else if (key === 'password') {
          if (controlErrors['required']) {
            errors.push({
              field: 'Mot de passe',
              message: 'Le mot de passe est requis'
            });
          } else if (controlErrors['minlength']) {
            errors.push({
              field: 'Mot de passe',
              message: `Minimum ${this.formConfig.passwordMinLength} caractères requis`
            });
          } else if (controlErrors['maxlength']) {
            errors.push({
              field: 'Mot de passe',
              message: `Maximum ${this.formConfig.passwordMaxLength} caractères autorisés`
            });
          }
        }
      }
    });
    
    return errors;
  }

  /**
   * Gère les erreurs de connexion avec le service d'erreur
   */
  private handleLoginErrorWithService(error: HttpErrorResponse): void {
    // Erreur de connexion au serveur
    if (error.status === 0 || error.message?.includes('Http failure response')) {
      this.errorHandler.showConnectionError();
    }
    // Erreur d'authentification (login incorrect)
    else if (error.status === 401 || error.status === 403) {
      this.errorHandler.showLoginError();
    }
    // Erreur de chargement de données
    else if (error.status === 404) {
      this.errorHandler.showDataLoadError();
    }
    // Autres erreurs serveur
    else {
      // Utiliser showBackendError pour les erreurs détaillées
      this.errorHandler.showBackendError(error, 'Erreur de connexion');
    }
  }

  // Ancienne méthode conservée pour compatibilité mais dépréciée
  private handleLoginError(error: HttpErrorResponse): void {
    // Déléguer à la nouvelle méthode
    this.handleLoginErrorWithService(error);
  }

  forgotPassword(event: Event): void {
    event.preventDefault();
    // Simulation de redirection vers la page de réinitialisation
    console.log('Redirection vers la page de réinitialisation du mot de passe');
    this.router.navigate(['/forgot-password']);
  }

  clearError(): void {
    this.errorMessage = '';
  }

  // Vérifier si le nom d'utilisateur contient des espaces
  hasWhitespaceInUsername(): boolean {
    const username = this.f['username'].value;
    return username && username.includes(' ');
  }

  // Suggestion de correction pour le nom d'utilisateur
  suggestUsernameCorrection(): string {
    const username = this.f['username'].value;
    if (username && username.includes(' ')) {
      return username.replace(/\s+/g, '_');
    }
    return '';
  }

  getCurrentDate(): string {
    const now = new Date();
    return now.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }
}