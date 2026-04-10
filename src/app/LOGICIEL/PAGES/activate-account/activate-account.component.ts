import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ActivationService } from '../../Service/activation.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-activate-account',
  standalone: true,
  imports: [RouterModule, CommonModule, ReactiveFormsModule],
  templateUrl: './activate-account.component.html',
  styleUrls: ['./activate-account.component.css']
})
export class ActivateAccountComponent implements OnInit {
  // Formulaire
  form: FormGroup;
  
  // Données
  resetToken: string = '';      // ✅ De l'URL
  publicId: string = '';        // ✅ Du backend (userPublicId)
  userInfo: any = null;
  
  // États
  step: 'verifying' | 'form' | 'success' | 'error' = 'verifying';
  isLoading: boolean = false;
  
  // Messages
  message: string = 'Vérification du lien d\'activation...';
  errorMessage: string = '';
  
  // UI
  showPassword: boolean = false;
  showConfirmPassword: boolean = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private activationService: ActivationService
  ) {
    this.form = this.fb.group({
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required]
    }, { validators: this.passwordMatchValidator });
  }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      this.resetToken = params['uid'];
      
      console.log('🔗 ===== ACTIVATION COMPTE =====');
      console.log('📌 ResetToken reçu:', this.resetToken);
      
      if (!this.resetToken) {
        this.handleError('Lien invalide : token manquant');
        return;
      }
      
      this.verifierLien();
    });
  }

  passwordMatchValidator(g: FormGroup) {
    const password = g.get('password')?.value;
    const confirmPassword = g.get('confirmPassword')?.value;
    return password === confirmPassword ? null : { mismatch: true };
  }

  /**
   * ✅ ÉTAPE 1: Vérifier le lien et récupérer le publicId
   */
  verifierLien(): void {
    this.step = 'verifying';
    this.isLoading = true;
    this.message = 'Vérification du lien...';
    
    console.log('📞 GET /api/v1/verifierLien/' + this.resetToken);
    
    this.activationService.verifierLien(this.resetToken).subscribe({
      next: (reponse: any) => {
        console.log('✅ Réponse reçue:', reponse);
        this.isLoading = false;
        
        if (reponse.valid === true) {
          // ✅ RÉCUPÉRATION DU PUBLIC ID
          if (reponse.userPublicId) {
            this.publicId = reponse.userPublicId;
            console.log('✅ PUBLIC ID RÉCUPÉRÉ:', this.publicId);
          } else {
            console.error('❌ userPublicId manquant dans la réponse');
            this.handleError('Erreur de configuration serveur');
            return;
          }
          
          // ✅ Stocker les infos utilisateur si présentes
          if (reponse.user) {
            this.userInfo = reponse.user;
          } else {
            // Infos minimales
            this.userInfo = {
              email: `user-${this.publicId.substring(0, 8)}@exemple.com`
            };
          }
          
          // ✅ AFFICHER LE FORMULAIRE
          this.step = 'form';
          this.message = '';
          
        } else {
          console.log('❌ Lien invalide:', reponse.message);
          this.handleError(reponse.message || 'Lien invalide ou expiré');
        }
      },
      error: (erreur) => {
        console.error('❌ Erreur vérification:', erreur);
        this.isLoading = false;
        this.handleError(erreur.message || 'Erreur de vérification du lien');
      }
    });
  }

  /**
   * ✅ ÉTAPE 2: Activer le compte avec le publicId
   */
  onSubmit(): void {
    console.log('📝 === ÉTAPE 2 - ACTIVATION ===');
    
    // Validation du formulaire
    if (this.form.invalid) {
      if (this.form.hasError('mismatch')) {
        this.errorMessage = 'Les mots de passe ne correspondent pas';
      } else if (this.form.get('password')?.hasError('required')) {
        this.errorMessage = 'Le mot de passe est requis';
      } else if (this.form.get('password')?.hasError('minlength')) {
        this.errorMessage = 'Le mot de passe doit contenir au moins 8 caractères';
      }
      this.markFormAsTouched();
      return;
    }

    // ✅ Vérification du publicId
    if (!this.publicId) {
      console.error('❌ ERREUR: publicId est vide');
      this.errorMessage = 'Identifiant utilisateur manquant';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    
    const newPassword = this.form.value.password;
    
    console.log('📞 PUT /api/v1/users/change_password_first_connexion/' + this.publicId);
    console.log('📦 Body:', { newPassword: '********' });

    this.activationService.changerMotDePassePremiereConnexion(this.publicId, newPassword)
      .subscribe({
        next: (reponse) => {
          console.log('✅ Activation réussie:', reponse);
          this.isLoading = false;
          
          this.step = 'success';
          this.message = 'Compte activé avec succès !';
          
          setTimeout(() => {
            this.router.navigate(['/login'], {
              queryParams: { 
                email: this.userInfo?.email,
                activated: true 
              }
            });
          }, 3000);
        },
        error: (erreur) => {
          console.error('❌ Erreur activation:', erreur);
          this.isLoading = false;
          this.errorMessage = erreur.message || 'Erreur lors de l\'activation';
        }
      });
  }

  private handleError(message: string): void {
    this.step = 'error';
    this.errorMessage = message;
    console.error('💥 Erreur:', message);
    
    setTimeout(() => {
      this.router.navigate(['/login']);
    }, 10000);
  }

  private markFormAsTouched(): void {
    Object.keys(this.form.controls).forEach(key => {
      this.form.get(key)?.markAsTouched();
    });
  }

  togglePasswordVisibility(): void { this.showPassword = !this.showPassword; }
  toggleConfirmPasswordVisibility(): void { this.showConfirmPassword = !this.showConfirmPassword; }
  retry(): void { this.verifierLien(); }
  goToLogin(): void { this.router.navigate(['/login']); }
}