// email-configuration.component.ts
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EmailConfigurationService } from '../email-configuration.service';
import { EmailConfiguration, EmailConfigurationListResponse, EmailConfigurationResponse, ApiResponse } from '../email-configuration';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';


@Component({
  selector: 'app-email-configuration',
  standalone: true,
    imports: [RouterModule, CommonModule,ReactiveFormsModule],
  templateUrl: './email-configuration.component.html',
  styleUrls: ['./email-configuration.component.css']
})
export class EmailConfigurationComponent implements OnInit {
  configurations: EmailConfiguration[] = [];
  configurationForm: FormGroup;
  selectedPublicId: string | null = null;
  isEditing = false;
  loading = false;
  message: { text: string; type: 'success' | 'error' } | null = null;

  constructor(
    private emailConfigService: EmailConfigurationService,
    private fb: FormBuilder
  ) {
    this.configurationForm = this.fb.group({
      host: ['', Validators.required],
      port: [587, [Validators.required, Validators.min(1), Validators.max(65535)]],
      username: ['', Validators.required],
      password: ['', Validators.required],
      protocol: ['SMTP', Validators.required],
      smtpAuth: [true],
      startTls: [true],
      fromEmail: ['', [Validators.required, Validators.email]],
      actif: [false]
    });
  }

  ngOnInit(): void {
    this.loadConfigurations();
  }

  /**
   * Charger toutes les configurations
   */
  loadConfigurations(): void {
    this.loading = true;
    this.emailConfigService.getAllConfigurations().subscribe({
      next: (response: EmailConfigurationListResponse) => {
        if (response.code === 200) {
          // response.data est un tableau EmailConfiguration[]
          this.configurations = response.data;
          this.showMessage('Configurations chargées avec succès', 'success');
        } else {
          this.showMessage(response.description || 'Erreur lors du chargement', 'error');
        }
        this.loading = false;
      },
      error: (err: any) => {
        this.showMessage(err.message || 'Erreur de connexion au serveur', 'error');
        this.loading = false;
        console.error('Erreur détaillée:', err);
      }
    });
  }

  /**
   * Soumettre le formulaire
   */
  onSubmit(): void {
    if (this.configurationForm.invalid) {
      Object.keys(this.configurationForm.controls).forEach(key => {
        this.configurationForm.get(key)?.markAsTouched();
      });
      return;
    }

    this.loading = true;
    const formValue = this.configurationForm.value;

    if (this.isEditing && this.selectedPublicId) {
      // Mise à jour
      this.emailConfigService.updateConfiguration(this.selectedPublicId, formValue).subscribe({
        next: (response: EmailConfigurationResponse) => {
          if (response.code === 200) {
            this.showMessage('Configuration mise à jour avec succès', 'success');
            this.resetForm();
            this.loadConfigurations();
          } else {
            this.showMessage(response.description || 'Erreur lors de la mise à jour', 'error');
          }
          this.loading = false;
        },
        error: (err: any) => {
          this.handleError(err, 'mise à jour');
        }
      });
    } else {
      // Ajout
      this.emailConfigService.createConfiguration(formValue).subscribe({
        next: (response: EmailConfigurationResponse) => {
          if (response.code === 200) {
            this.showMessage('Configuration ajoutée avec succès', 'success');
            this.resetForm();
            this.loadConfigurations();
          } else {
            this.showMessage(response.description || 'Erreur lors de l\'ajout', 'error');
          }
          this.loading = false;
        },
        error: (err: any) => {
          this.handleError(err, 'ajout');
        }
      });
    }
  }

  /**
   * Éditer une configuration
   */
  editConfiguration(config: EmailConfiguration): void {
    this.selectedPublicId = config.publicId || null;
    this.isEditing = true;
    
    this.configurationForm.patchValue({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
      protocol: config.protocol,
      smtpAuth: config.smtpAuth,
      startTls: config.startTls,
      fromEmail: config.fromEmail,
      actif: config.actif
    });
  }

  /**
   * Activer une configuration
   */
  enableConfiguration(publicId: string): void {
    this.loading = true;
    this.emailConfigService.enableConfiguration(publicId).subscribe({
      next: (response: ApiResponse<any>) => {
        if (response.code === 200) {
          this.showMessage('Configuration activée avec succès', 'success');
          this.loadConfigurations();
        } else {
          this.showMessage(response.description || 'Erreur lors de l\'activation', 'error');
        }
        this.loading = false;
      },
      error: (err: any) => {
        this.handleError(err, 'activation');
      }
    });
  }

  /**
   * Désactiver une configuration
   */
  disableConfiguration(publicId: string): void {
    this.loading = true;
    this.emailConfigService.disableConfiguration(publicId).subscribe({
      next: (response: ApiResponse<any>) => {
        if (response.code === 200) {
          this.showMessage('Configuration désactivée avec succès', 'success');
          this.loadConfigurations();
        } else {
          this.showMessage(response.description || 'Erreur lors de la désactivation', 'error');
        }
        this.loading = false;
      },
      error: (err: any) => {
        this.handleError(err, 'désactivation');
      }
    });
  }

  /**
   * Supprimer une configuration
   */
  deleteConfiguration(publicId: string): void {
    if (confirm('Êtes-vous sûr de vouloir supprimer cette configuration ?')) {
      this.loading = true;
      this.emailConfigService.deleteConfiguration(publicId).subscribe({
        next: (response: ApiResponse<any>) => {
          if (response.code === 200) {
            this.showMessage('Configuration supprimée avec succès', 'success');
            this.loadConfigurations();
          } else {
            this.showMessage(response.description || 'Erreur lors de la suppression', 'error');
          }
          this.loading = false;
        },
        error: (err: any) => {
          this.handleError(err, 'suppression');
        }
      });
    }
  }

  /**
   * Gestionnaire d'erreurs
   */
  private handleError(err: any, action: string): void {
    console.error(`Erreur lors de la ${action}:`, err);
    
    let errorMessage = `Erreur lors de la ${action}`;
    
    if (err.message) {
      errorMessage = err.message;
    } else if (err.error && err.error.description) {
      errorMessage = err.error.description;
    }
    
    this.showMessage(errorMessage, 'error');
    this.loading = false;
  }

  /**
   * Réinitialiser le formulaire
   */
  resetForm(): void {
    this.configurationForm.reset({
      port: 587,
      protocol: 'SMTP',
      smtpAuth: true,
      startTls: true,
      actif: false
    });
    this.selectedPublicId = null;
    this.isEditing = false;
  }

  /**
   * Afficher un message
   */
  private showMessage(text: string, type: 'success' | 'error'): void {
    this.message = { text, type };
    setTimeout(() => {
      this.message = null;
    }, 5000);
  }

  /**
   * Vérifier si un champ est invalide
   */
  isFieldInvalid(fieldName: string): boolean {
    const field = this.configurationForm.get(fieldName);
    return field ? (field.invalid && (field.dirty || field.touched)) : false;
  }
}