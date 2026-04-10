import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ChangePasswordService } from '../../Service/change-password.service';
import { ChangePasswordRequest, ChangePasswordResponse, User } from '../../Model/user';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './change-password.component.html',
  styleUrls: ['./change-password.component.css']
})
export class ChangePasswordComponent implements OnInit {
  changePasswordForm!: FormGroup;
  userId: string = '';
  isLoading: boolean = false;
  isLoadingUser: boolean = false;
  message: string = '';
  messageType: 'success' | 'error' | '' = '';
  
  showPassword: { [key: string]: boolean } = {
    currentPassword: false,
    newPassword: false,
    confirmPassword: false
  };
  
  userExists: boolean = false;
  userInfo: User | null = null;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    public router: Router,
    private changePasswordService: ChangePasswordService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.getUserIdFromRoute();
  }

  private initForm(): void {
    this.changePasswordForm = this.fb.group({
      currentPassword: ['', [Validators.required, Validators.minLength(6)]],
      newPassword: ['', [
        Validators.required,
        Validators.minLength(8),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\$!%*?&])[A-Za-z\d\$!%*?&]{8,}$/)
      ]],
      confirmPassword: ['', [Validators.required]]
    }, { 
      validators: this.passwordMatchValidator 
    });
  }

  private passwordMatchValidator(form: FormGroup): { [key: string]: boolean } | null {
    const newPassword = form.get('newPassword')?.value;
    const confirmPassword = form.get('confirmPassword')?.value;
    
    if (newPassword && confirmPassword && newPassword !== confirmPassword) {
      return { passwordMismatch: true };
    }
    return null;
  }

  private getUserIdFromRoute(): void {
    this.route.params.subscribe(params => {
      this.userId = params['id'] || params['userId'] || params['publicId'] || '';
      
      console.log('🔍 Paramètre détecté:', this.userId);
      
      if (!this.userId) {
        this.showMessage('ID utilisateur manquant dans l\'URL', 'error');
        return;
      }

      this.loadUserInfo();
    });
  }

  private loadUserInfo(): void {
    this.isLoadingUser = true;
    
    this.changePasswordService.getUserById(this.userId).subscribe({
      next: (user: User) => {
        this.userExists = true;
        this.userInfo = user;
        this.isLoadingUser = false;
        
        console.log('✅ Informations utilisateur:', user);
        
        // Pré-remplir le formulaire
        this.changePasswordForm.patchValue({
          userId: this.userId
        });
      },
      error: (error) => {
        this.userExists = false;
        this.isLoadingUser = false;
        this.showMessage('Utilisateur non trouvé. Le lien peut être expiré ou invalide.', 'error');
        console.error('❌ Erreur chargement utilisateur:', error);
      }
    });
  }

  // Méthodes utilitaires pour l'interface utilisateur
  togglePasswordVisibility(field: string): void {
    this.showPassword[field] = !this.showPassword[field];
  }

  getPasswordFieldType(field: string): string {
    return this.showPassword[field] ? 'text' : 'password';
  }

  getPasswordStrength(password: string): number {
    let strength = 0;
    
    if (password.length >= 8) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/\d/.test(password)) strength++;
    if (/[\$!%*?&]/.test(password)) strength++;
    
    return strength;
  }

  getStrengthClass(strength: number): string {
    if (strength <= 2) return 'weak';
    if (strength === 3) return 'medium';
    return 'strong';
  }

  getStrengthText(strength: number): string {
    if (strength <= 2) return 'Faible';
    if (strength === 3) return 'Moyen';
    return 'Fort';
  }

  formatDate(date: Date | string | undefined): string {
    if (!date) return 'Non disponible';
    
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

  getStatusBadgeClass(status: boolean | undefined): string {
    if (status === undefined) return 'bg-secondary';
    return status ? 'bg-success' : 'bg-danger';
  }

  getStatusText(status: boolean | undefined): string {
    if (status === undefined) return 'Inconnu';
    return status ? 'Actif' : 'Inactif';
  }

  getPremiereConnexionBadgeClass(isFirstLogin: boolean | undefined): string {
    if (isFirstLogin === undefined) return 'bg-secondary';
    return isFirstLogin ? 'bg-warning' : 'bg-success';
  }

  getPremiereConnexionText(isFirstLogin: boolean | undefined): string {
    if (isFirstLogin === undefined) return 'Inconnu';
    return isFirstLogin ? 'Première connexion' : 'Déjà connecté';
  }

  getRoleBadgeClass(role: string | undefined): string {
    if (!role) return 'bg-secondary';
    
    const roles = role.split(',').map(r => r.trim());
    const mainRole = roles[0] || '';
    
    switch(mainRole) {
      case 'ADMIN': return 'bg-danger';
      case 'CE': return 'bg-primary';
      case 'DGAP': return 'bg-info';
      case 'DSL': return 'bg-success';
      case 'SUPPORT': return 'bg-warning';
      default: return 'bg-secondary';
    }
  }

  getRoleDisplayName(role: string | undefined): string {
    if (!role) return 'Non défini';
    
    const roles = role.split(',').map(r => r.trim());
    return roles.join(', ');
  }

  private markAllFieldsAsTouched(): void {
    Object.keys(this.changePasswordForm.controls).forEach(key => {
      const control = this.changePasswordForm.get(key);
      control?.markAsTouched();
    });
  }

  private showMessage(message: string, type: 'success' | 'error'): void {
    this.message = message;
    this.messageType = type;
    
    if (type === 'success') {
      setTimeout(() => {
        this.message = '';
        this.messageType = '';
      }, 5000);
    }
  }

  onSubmit(): void {
    if (this.changePasswordForm.invalid || !this.userId || !this.userExists) {
      if (!this.userExists) {
        this.showMessage('Utilisateur non trouvé. Veuillez vérifier le lien.', 'error');
      }
      this.markAllFieldsAsTouched();
      return;
    }

    this.isLoading = true;
    this.message = '';
    this.messageType = '';

    const formData = this.changePasswordForm.value;
    const request: ChangePasswordRequest = {
      currentPassword: formData.currentPassword,
      newPassword: formData.newPassword,
      userId: this.userId
    };

    console.log('📤 Envoi des données:', request);

    this.changePasswordService.changePassword(this.userId, request).subscribe({
      next: (response: ChangePasswordResponse) => {
        this.isLoading = false;
        this.showMessage(response.message || 'Mot de passe changé avec succès !', 'success');
        
        // Si c'est une première connexion, on peut rediriger vers le login
        if (response.premiereConnexion === false && this.userInfo?.premiereConnexion) {
          setTimeout(() => {
            this.router.navigate(['/login'], {
              queryParams: { 
                message: 'Votre mot de passe a été changé avec succès. Vous pouvez maintenant vous connecter.' 
              }
            });
          }, 3000);
        } else {
          setTimeout(() => {
            this.router.navigate(['/login']);
          }, 3000);
        }
      },
      error: (error) => {
        this.isLoading = false;
        console.error('❌ Erreur complète:', error);
        
        let errorMessage = 'Erreur lors du changement de mot de passe';
        
        if (error.message.includes('Utilisateur non trouvé')) {
          errorMessage = 'Utilisateur non trouvé. Contactez l\'administrateur.';
        } else if (error.message.includes('Données invalides')) {
          errorMessage = 'Vérifiez que le mot de passe actuel est correct.';
        } else if (error.message.includes('currentPassword')) {
          errorMessage = 'Le mot de passe actuel est incorrect.';
        }
        
        this.showMessage(errorMessage, 'error');
      }
    });
  }
}