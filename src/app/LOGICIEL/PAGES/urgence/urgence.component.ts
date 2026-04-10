import { UrgenceRequestMultiActeur } from './../../Model/urgence';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject, takeUntil, forkJoin, Observable } from 'rxjs';
import { CommonModule } from '@angular/common';
import Swal from 'sweetalert2';
import { Acteur } from '../../Model/acteur';
import { PageRequest, ApiResponse } from '../../Model/filial';
import { Statuts } from '../../Model/statuts';
import { Urgence, UrgenceRequest, UrgenceFiltreParams, Page } from '../../Model/urgence';
import { PaginatedApiResponse, PageResponse } from '../../rapport.service';
import { ActeurService } from '../../Service/acteur.service';
import { FilialeService } from '../../Service/filiale.service';
import { StatutsService } from '../../Service/statuts.service';
import { UrgenceService } from '../../Service/urgence.service';
import { Filiale, AuthService } from '../Auth/auth.service';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-urgence',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink],
  templateUrl: './urgence.component.html',
  styleUrls: ['./urgence.component.css']
})
export class UrgenceComponent implements OnInit {
  // États d'interface
  showAddForm = false;
  isEditing = false;
  currentUrgenceId: string | null = null;
  searchTerm = '';
  loading = false;
  saving = false;

  // Données
  urgences: Urgence[] = [];
  filteredUrgences: Urgence[] = [];
  acteurs: Acteur[] = [];
  statutsList: Statuts[] = [];
  filiales: Filiale[] = [];
  userFiliale: string = '';

  // Pagination
  currentPage = 0;
  pageSize = 10;
  totalPages = 0;
  totalElements = 0;
  paginatedUrgences: Urgence[] = [];

  // Filtres
  showFilters = false;
  filtreForm: FormGroup;
  filtreActeurId: string = '';
  filtreStatutsId: string = '';
  filtrePriorite: string = '';
  filtreEtat: string = '';
  filtreDateFrom: string = '';
  filtreDateTo: string = '';

  // Détails
  showDetails = false;
  selectedUrgence: Urgence | null = null;
  loadingDetails = false;
  selectedActeurs: string[] = [];

  // Formulaire principal
  urgenceForm: FormGroup;

  // Formulaire de clôture (popup)
  showCloturePopup = false;
  urgenceToCloture: Urgence | null = null;
  clotureForm: FormGroup;

  private destroy$ = new Subject<void>();
  userRole: string | undefined;
  router: any;
  route: any;

  constructor(
    private fb: FormBuilder,
    public urgenceService: UrgenceService,
    private acteurService: ActeurService,
    private statutsService: StatutsService,
    private authService: AuthService,
    private filialeService: FilialeService,
  ) {
    this.urgenceForm = this.fb.group({
      description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
      dateButoire: ['', [Validators.required]],
      dateSaisie: ['', [Validators.required]],
      acteurs: [[], []],  // Pas de validateur required ici (géré dans le code)
  acteurId: ['', []],  // Pas de validateur required ici (géré dans le code)
      priorite: ['', [Validators.required]],
      obervationFiliale: ['', [Validators.maxLength(500)]],
      statutsPublicId: ['', [Validators.required]],
      etat: ['OUVERT', [Validators.required]]
    });

    this.filtreForm = this.fb.group({
      searchTerm: [''],
      acteurId: [''],
      statutsId: [''],
      priorite: [''],
      etat: [''],
      dateFrom: [''],
      dateTo: ['']
    });

    this.clotureForm = this.fb.group({
      recommandationDirection: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]]
    });
  }

  get f() { return this.urgenceForm.controls; }
  get ff() { return this.filtreForm.controls; }
  get cf() { return this.clotureForm.controls; }

  // ==================== MÉTHODES SWEETALERT ====================

  private showSuccess(message: string, title: string = 'Succès'): void {
    Swal.fire({
      icon: 'success',
      title: title,
      text: message,
      timer: 2000,
      showConfirmButton: false,
      timerProgressBar: true
    });
  }

  private showBackendError(error: any, defaultMessage: string = 'Une erreur est survenue'): void {
    console.error('Erreur reçue:', error);

    let errorMessage = error.message || error.error?.message || error.error?.description || defaultMessage;
    let errorDetails = error.details || error.error?.details || '';
    let statusCode = error.status || error.error?.statusCode || '';

    errorMessage = errorMessage.replace(/^["']|["']$/g, '');

    let htmlContent = `
      <div style="text-align: left;">
        <div class="alert alert-danger mb-3" style="background-color: #f8d7da; border-left: 4px solid #dc3545; padding: 12px; border-radius: 5px;">
          <i class="fas fa-exclamation-circle me-2" style="color: #721c24;"></i>
          <strong style="color: #721c24;">${this.escapeHtml(errorMessage)}</strong>
        </div>
    `;

    if (errorDetails) {
      htmlContent += `
        <div class="mt-3">
          <strong>📋 Détails :</strong>
          <div style="background-color: #f8f9fa; padding: 10px; border-radius: 5px; margin-top: 5px; font-size: 13px;">
            ${this.escapeHtml(errorDetails)}
          </div>
        </div>
      `;
    }

    if (statusCode) {
      htmlContent += `
        <div class="mt-2">
          <span class="badge bg-secondary">Code: ${statusCode}</span>
        </div>
      `;
    }

    const now = new Date();
    const formattedDate = now.toLocaleDateString('fr-FR');
    const formattedTime = now.toLocaleTimeString('fr-FR');

    htmlContent += `
      <hr class="my-3">
      <div class="text-muted small">
        <i class="fas fa-clock me-1"></i> ${formattedDate} à ${formattedTime}
      </div>
    `;

    htmlContent += `</div>`;

    Swal.fire({
      title: '❌ Erreur',
      html: htmlContent,
      icon: 'error',
      confirmButtonText: 'Fermer',
      confirmButtonColor: '#dc3545',
      width: '500px'
    });
  }

  private showValidationError(message: string): void {
    Swal.fire({
      title: '⚠️ Validation',
      html: `
        <div style="text-align: left;">
          <div class="alert alert-warning mb-0" style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; border-radius: 5px;">
            <i class="fas fa-exclamation-triangle me-2" style="color: #856404;"></i>
            <strong style="color: #856404;">${this.escapeHtml(message)}</strong>
          </div>
        </div>
      `,
      icon: 'warning',
      confirmButtonText: 'OK',
      confirmButtonColor: '#ffc107'
    });
  }

  private showConfirmDelete(description: string): Promise<boolean> {
    const shortDesc = description.length > 50 ? description.substring(0, 50) + '...' : description;
    return Swal.fire({
      title: 'Confirmation de suppression',
      html: `
        <div class="text-center">
          <i class="fas fa-trash-alt" style="font-size: 48px; color: #dc3545; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir supprimer l'urgence :</p>
          <p><strong>"${this.escapeHtml(shortDesc)}"</strong></p>
          <p class="text-danger">Cette action est irréversible</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Oui, supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((result) => result.isConfirmed);
  }

  private showConfirmCloture(): Promise<boolean> {
    return Swal.fire({
      title: 'Confirmation de clôture',
      html: `
        <div class="text-center">
          <i class="fas fa-check-circle" style="font-size: 48px; color: #28a745; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir clôturer cette urgence ?</p>
          <p class="text-warning">Cette action est irréversible</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, clôturer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#28a745',
      cancelButtonColor: '#6c757d'
    }).then((result) => result.isConfirmed);
  }

  private showLoading(message: string = 'Chargement en cours...'): void {
    Swal.fire({
      title: message,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
  }

  private closeLoading(): void {
    Swal.close();
  }

  private showInfo(message: string, title: string = 'Information'): void {
    Swal.fire({
      icon: 'info',
      title: title,
      text: message,
      confirmButtonText: 'OK',
      confirmButtonColor: '#3085d6'
    });
  }

  private escapeHtml(str: string): string {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  ngOnInit(): void {
    this.loadData();
    this.loadUserFiliale();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.loadUrgences();
    this.loadActeurs();
    this.loadStatuts();
    this.loadFiliales();
  }

  loadUserFiliale(): void {
    const currentUser = this.authService.getCurrentUser();
    this.userFiliale = currentUser?.filiale || '';
  }

  loadUrgences(): void {
    this.loading = true;

    const paginationParams: PageRequest = {
      page: this.currentPage,
      size: this.pageSize,
      sort: 'createdAt',
      direction: 'desc'
    };

    const userRole = this.authService.getUserRole();
    const currentUser = this.authService.getCurrentUser();

    console.log('👤 Rôle utilisateur:', userRole);
    console.log('👤 Filiale utilisateur:', currentUser?.filiale);

    let urgencesObservable: Observable<PaginatedApiResponse<Urgence>>;

    if (userRole === 'CE') {
      if (currentUser?.filiale && currentUser.filiale !== 'ALL') {
        const filtreParams: UrgenceFiltreParams = {
          page: this.currentPage,
          size: this.pageSize,
          filiale: currentUser.filiale,
          recommandationDirection: ''
        };

        this.urgenceService.filterUrgences(filtreParams).pipe(
          takeUntil(this.destroy$)
        ).subscribe({
          next: (response: ApiResponse<Page<Urgence>>) => {
            if (response.code === 200 && response.data) {
              this.urgences = response.data.content || [];
              this.filteredUrgences = [...this.urgences];
              this.totalElements = response.data.totalElements || 0;
              this.totalPages = response.data.totalPages || 0;
              this.currentPage = response.data.number || 0;
              this.pageSize = response.data.size || 10;
              this.updatePagination();
            }
            this.loading = false;
          },
          error: (error: any) => {
            console.error('❌ Erreur chargement urgences CE:', error);
            this.showBackendError(error, 'Erreur lors du chargement des urgences');
            this.loading = false;
          }
        });
        return;
      } else {
        urgencesObservable = this.urgenceService.getUrgencesByCurrentUser(paginationParams);
      }
    } else {
      urgencesObservable = this.urgenceService.getAllUrgencesPaginated(paginationParams);
    }

    if (urgencesObservable) {
      urgencesObservable.pipe(takeUntil(this.destroy$)).subscribe({
        next: (response: PaginatedApiResponse<Urgence>) => {
          this.handlePaginatedResponse(response.data);
          this.loading = false;
        },
        error: (error: any) => {
          console.error('❌ Erreur chargement urgences:', error);
          this.showBackendError(error, 'Erreur lors du chargement des urgences');
          this.loading = false;
        }
      });
    }
  }

  loadActeurs(): void {
    this.acteurService.getAllActeurs()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Acteur[]>) => {
          if (response.code === 200) {
            this.acteurs = response.data.filter(a => a.status === 'DISPONIBLE');
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement acteurs:', error);
          this.showBackendError(error, 'Erreur lors du chargement des acteurs');
        }
      });
  }

  loadStatuts(): void {
    this.statutsService.getAllStatuts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Statuts[]>) => {
          if (response.code === 200) {
            this.statutsList = response.data.filter(s => s.status === 'DISPONIBLE');
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement statuts:', error);
          this.showBackendError(error, 'Erreur lors du chargement des statuts');
        }
      });
  }

  loadFiliales(): void {
    this.filialeService.getAllFiliales()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          if (response?.code === 200) {
            if (response.data?.content && Array.isArray(response.data.content)) {
              this.filiales = response.data.content;
            } else if (Array.isArray(response.data)) {
              this.filiales = response.data;
            }
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement filiales:', error);
          this.showBackendError(error, 'Erreur lors du chargement des filiales');
        }
      });
  }

  private handlePaginatedResponse(page: PageResponse<Urgence>): void {
    this.urgences = page.content || [];
    this.filteredUrgences = [...this.urgences];
    this.totalElements = page.totalElements || 0;
    this.totalPages = page.totalPages || 0;
    this.currentPage = page.number || 0;
    this.pageSize = page.size || 10;
    this.updatePagination();
  }

  // ==================== MÉTHODES FORMULAIRE ====================
showAddUrgence(): void {
  this.showAddForm = true;
  this.isEditing = false;
  this.currentUrgenceId = null;

  const today = new Date().toISOString().split('T')[0];
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const nextWeekStr = nextWeek.toISOString().split('T')[0];

  this.urgenceForm.reset({
    dateSaisie: today,
    dateButoire: nextWeekStr,
    priorite: 'NON_URGENT',
    etat: 'OUVERT',
    acteurs: [],      // Tableau vide pour la création
    acteurId: '',      // Vide pour la création
    description: '',
    obervationFiliale: '',
    statutsPublicId: ''
  });
}

editUrgence(urgence: Urgence): void {
  this.showAddForm = true;
  this.isEditing = true;
  this.currentUrgenceId = urgence.publicId;

  // Récupérer l'ID de l'acteur unique pour la modification
  let acteurId = '';
  if (urgence.acteurs && Array.isArray(urgence.acteurs) && urgence.acteurs.length > 0) {
    acteurId = urgence.acteurs[0].publicId;
  } else if (urgence.acteur) {
    acteurId = urgence.acteur.publicId;
  }

  // Réinitialiser complètement le formulaire avec les valeurs
  this.urgenceForm.patchValue({
    description: urgence.description || '',
    dateButoire: this.formatDateForInput(urgence.dateButoire),
    dateSaisie: this.formatDateForInput(urgence.dateSaisie),
    acteurs: [],                    // Tableau vide pour la modification
    acteurId: acteurId,             // ID de l'acteur pour la modification
    priorite: urgence.priorite || 'NON_URGENT',
    obervationFiliale: urgence.obervationFiliale || '',
    statutsPublicId: this.getStatutsPublicId(urgence),
    etat: urgence.etat || 'OUVERT'
  });

  // Marquer le champ acteurId comme touched pour éviter les erreurs de validation
  this.urgenceForm.get('acteurId')?.markAsTouched();
  this.urgenceForm.get('acteurId')?.updateValueAndValidity();
  
  console.log('🔧 Modification - acteurId sélectionné:', acteurId);
}

cancelForm(): void {
  this.showAddForm = false;
  this.isEditing = false;
  this.currentUrgenceId = null;
  this.selectedActeurs = [];
  this.urgenceForm.reset({
    priorite: 'NON_URGENT',
    etat: 'OUVERT',
    acteurs: [],
    acteurId: ''
  });
}
saveUrgence(): void {
  // Validation personnalisée selon le mode
  if (this.isEditing) {
    // Mode modification - vérifier acteurId
    const acteurId = this.urgenceForm.get('acteurId')?.value;
    if (!acteurId || acteurId === '') {
      this.showValidationError('Veuillez sélectionner un acteur');
      return;
    }
  } else {
    // Mode création - vérifier acteurs
    const acteurs = this.urgenceForm.get('acteurs')?.value;
    if (!acteurs || acteurs.length === 0) {
      this.showValidationError('Veuillez sélectionner au moins un acteur');
      return;
    }
  }

  // Vérifier les autres champs obligatoires
  if (this.urgenceForm.get('description')?.invalid ||
      this.urgenceForm.get('dateButoire')?.invalid ||
      this.urgenceForm.get('statutsPublicId')?.invalid) {
    this.markFormGroupTouched(this.urgenceForm);
    this.showValidationError('Veuillez remplir correctement tous les champs obligatoires');
    return;
  }

  this.saving = true;
  this.showLoading('Enregistrement en cours...');

  const formData = this.urgenceForm.value;

  if (this.isEditing && this.currentUrgenceId) {
    // ============ MODIFICATION : UN SEUL ACTEUR ============
    const selectedActeurId = formData.acteurId;

    const urgenceData = {
      description: formData.description,
      filiale: this.userFiliale,
      dateButoire: this.formatDateForAPI(formData.dateButoire),
      dateSaisie: this.formatDateForAPI(formData.dateSaisie),
      priorite: formData.priorite,
      obervationFiliale: formData.obervationFiliale || '',
      statuts: {
        publicId: formData.statutsPublicId
      },
      acteur: {
        publicId: selectedActeurId
      },
      etat: formData.etat
    };

    console.log('📤 MODIFICATION - Données:', urgenceData);

    this.urgenceService.updateUrgence(this.currentUrgenceId, urgenceData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<any>) => {
          this.closeLoading();
          if (response.code === 200 || response.code === 201) {
            this.showSuccess('Urgence modifiée avec succès', 'Succès');
            this.loadUrgences();
            setTimeout(() => this.cancelForm(), 1500);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de la modification'
            }, 'Erreur');
          }
          this.saving = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur modification:', error);
          this.showBackendError(error, 'Erreur lors de la modification');
          this.saving = false;
        }
      });
  } else {
    // ============ CRÉATION : PLUSIEURS ACTEURS ============
    const selectedActeurIds = formData.acteurs;

    const urgenceData = {
      description: formData.description,
      filiale: this.userFiliale,
      dateButoire: this.formatDateForAPI(formData.dateButoire),
      dateSaisie: this.formatDateForAPI(formData.dateSaisie),
      priorite: formData.priorite,
      obervationFiliale: formData.obervationFiliale || '',
      statuts: {
        publicId: formData.statutsPublicId
      },
      etat: formData.etat
    };

    console.log('📤 CRÉATION - Données:', urgenceData);
    console.log('🎭 IDs des acteurs:', selectedActeurIds);

    this.urgenceService.createUrgenceWithMultipleActeurs(urgenceData, selectedActeurIds)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<any>) => {
          this.closeLoading();
          if (response.code === 200 || response.code === 201) {
            this.showSuccess('Urgence(s) créée(s) avec succès', 'Succès');
            this.loadUrgences();
            setTimeout(() => this.cancelForm(), 1500);
          } else {
            this.showBackendError({
              message: response.description || 'Erreur lors de la création'
            }, 'Erreur');
          }
          this.saving = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur création:', error);
          this.showBackendError(error, 'Erreur lors de la création');
          this.saving = false;
        }
      });
  }
}


  private formatDateForAPI(date: string): string {
    if (!date) return '';
    return date;
  }

  // ==================== MÉTHODES CLÔTURE (POPUP) ====================

  showCloturePopupDialog(urgence: Urgence): void {
    this.urgenceToCloture = urgence;
    this.showCloturePopup = true;
    this.clotureForm.reset({
      recommandationDirection: urgence.recommandationDirection || ''
    });
  }

  closeCloturePopup(): void {
    this.showCloturePopup = false;
    this.urgenceToCloture = null;
    this.clotureForm.reset();
  }

  confirmCloture(): void {
    if (this.clotureForm.invalid) {
      this.markFormGroupTouched(this.clotureForm);
      this.showValidationError('Veuillez saisir une recommandation pour clôturer l\'urgence');
      return;
    }

    if (!this.urgenceToCloture) return;

    this.showConfirmCloture().then((confirmed) => {
      if (!confirmed) return;

      const recommandation = this.clotureForm.value.recommandationDirection;
      this.saving = true;
      this.showLoading('Clôture en cours...');

      this.urgenceService.cloturerUrgence(this.urgenceToCloture!.publicId, recommandation)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: ApiResponse<Urgence>) => {
            this.closeLoading();
            if (response.code === 200) {
              this.showSuccess('Urgence clôturée avec succès');
              this.loadUrgences();
              this.closeCloturePopup();
              if (this.selectedUrgence?.publicId === this.urgenceToCloture?.publicId) {
                this.selectedUrgence = response.data;
              }
            } else {
              this.showBackendError({
                message: response.description || 'Erreur lors de la clôture'
              }, 'Erreur');
            }
            this.saving = false;
          },
          error: (error: any) => {
            this.closeLoading();
            console.error('❌ Erreur clôture:', error);
            this.showBackendError(error, 'Erreur lors de la clôture');
            this.saving = false;
          }
        });
    });
  }

  // ==================== MÉTHODES CRUD ====================

  showUrgenceDetails(urgence: Urgence): void {
    this.selectedUrgence = urgence;
    this.showDetails = true;
  }

  closeDetails(): void {
    this.showDetails = false;
    this.selectedUrgence = null;
  }

  async deleteUrgence(publicId: string, description: string): Promise<void> {
    const confirmed = await this.showConfirmDelete(description);

    if (confirmed) {
      this.showLoading('Suppression en cours...');

      this.urgenceService.deleteUrgence(publicId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: ApiResponse<void>) => {
            this.closeLoading();
            if (response.code === 200) {
              this.showSuccess('Urgence supprimée avec succès');
              this.loadUrgences();
            } else {
              this.showBackendError({
                message: response.description || 'Erreur lors de la suppression'
              }, 'Erreur');
            }
          },
          error: (error: any) => {
            this.closeLoading();
            console.error('❌ Erreur suppression:', error);
            this.showBackendError(error, 'Erreur lors de la suppression');
          }
        });
    }
  }

  // ==================== MÉTHODES FILTRES ====================



  toggleFilters(): void {
    this.showFilters = !this.showFilters;
    if (!this.showFilters) {
      this.clearFilters();
    }
  }

  applyFilters(): void {
    const filtreParams: UrgenceFiltreParams = {
      page: 0,
      size: 100,
      recommandationDirection: ''
    };

    const formValues = this.filtreForm.value;
    const userRole = this.authService.getUserRole();
    const currentUser = this.authService.getCurrentUser();

    if (userRole === 'CE' && currentUser?.filiale && currentUser.filiale !== 'ALL') {
      filtreParams.filiale = currentUser.filiale;
    } else if (formValues.filiale) {
      filtreParams.filiale = formValues.filiale;
    } else if (this.userRole !== 'CE' && this.userFiliale !== 'ALL') {
      filtreParams.filiale = this.userFiliale;
    }

    if (formValues.description) {
      filtreParams.description = formValues.description;
    }
    if (formValues.dateButoireDebut) {
      filtreParams.dateButoireDebut = formValues.dateButoireDebut;
    }
    if (formValues.dateButoireFin) {
      filtreParams.dateButoireFin = formValues.dateButoireFin;
    }
    if (formValues.dateSaisieDebut) {
      filtreParams.dateSaisieDebut = formValues.dateSaisieDebut;
    }
    if (formValues.dateSaisieFin) {
      filtreParams.dateSaisieFin = formValues.dateSaisieFin;
    }
    if (formValues.acteurId) {
      const acteur = this.acteurs.find(a => a.publicId === formValues.acteurId);
      if (acteur) {
        filtreParams.acteurLibelle = acteur.libelle;
      }
    }
    if (formValues.priorite) {
      filtreParams.priorite = formValues.priorite;
    }
    if (formValues.obervationFiliale) {
      filtreParams.obervationFiliale = formValues.obervationFiliale;
    }
    if (formValues.statutsId) {
      const statut = this.statutsList.find(s => s.publicId === formValues.statutsId);
      if (statut) {
        filtreParams.statutsLibelle = statut.libelle;
      }
    }
    if (formValues.etat) {
      filtreParams.etat = formValues.etat;
    }

    console.log('🔍 Paramètres de filtrage envoyés:', filtreParams);

    this.loading = true;
    this.showLoading('Filtrage en cours...');

    this.urgenceService.filterUrgences(filtreParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Page<Urgence>>) => {
          this.closeLoading();
          if (response.code === 200 && response.data) {
            this.filteredUrgences = response.data.content || [];
            this.totalElements = response.data.totalElements || this.filteredUrgences.length;
            this.totalPages = Math.ceil(this.totalElements / this.pageSize);
            this.currentPage = 0;
            this.updatePagination();
            this.showSuccess(`${this.filteredUrgences.length} urgence(s) trouvée(s)`, 'Filtrage terminé');
          }
          this.loading = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur filtrage:', error);
          this.showBackendError(error, 'Erreur lors du filtrage des urgences');
          this.loading = false;
        }
      });
  }

  clearFilters(): void {
    this.filtreForm.reset();
    this.applyFilters();
  }

  searchUrgences(): void {
    if (!this.searchTerm.trim()) {
      this.clearSearch();
      return;
    }

    const filtreParams: UrgenceFiltreParams = {
      page: 0,
      size: 100,
      description: this.searchTerm,
      recommandationDirection: ''
    };

    const userRole = this.authService.getUserRole();
    const currentUser = this.authService.getCurrentUser();

    if (userRole === 'CE' && currentUser?.filiale && currentUser.filiale !== 'ALL') {
      filtreParams.filiale = currentUser.filiale;
    } else if (this.userRole !== 'CE' && this.userFiliale !== 'ALL') {
      filtreParams.filiale = this.userFiliale;
    }

    this.loading = true;
    this.showLoading('Recherche en cours...');

    this.urgenceService.filterUrgences(filtreParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Page<Urgence>>) => {
          this.closeLoading();
          if (response.code === 200 && response.data) {
            this.filteredUrgences = response.data.content || [];
            this.totalElements = response.data.totalElements || this.filteredUrgences.length;
            this.totalPages = Math.ceil(this.totalElements / this.pageSize);
            this.currentPage = 0;
            this.updatePagination();
            this.showSuccess(`${this.filteredUrgences.length} urgence(s) trouvée(s)`, 'Recherche terminée');
          }
          this.loading = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur recherche:', error);
          this.showBackendError(error, 'Erreur lors de la recherche');
          this.loading = false;
        }
      });
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.loadUrgences();
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  getActeurPublicId(urgence: Urgence): string {
    return urgence.acteur?.publicId || '';
  }

  getStatutsPublicId(urgence: Urgence): string {
    return urgence.statuts?.publicId || '';
  }

  getActeurLibelle(acteurPublicId: string): string {
    if (!acteurPublicId) return 'N/A';
    const acteur = this.acteurs.find(a => a.publicId === acteurPublicId);
    return acteur ? acteur.libelle : 'N/A';
  }

  getStatutsLibelle(statutsPublicId: string): string {
    if (!statutsPublicId) return 'N/A';
    const statut = this.statutsList.find(s => s.publicId === statutsPublicId);
    return statut ? statut.libelle : 'N/A';
  }

  private formatDateForInput(date: Date | string): string {
    if (!date) return '';
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  formatDateDisplay(date: Date | string): string {
    if (!date) return 'N/A';
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  formatDateTimeDisplay(date: Date | string): string {
    if (!date) return 'N/A';
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getEtatBadgeClass(urgence: Urgence): string {
    return this.urgenceService.getEtatBadgeClass(urgence);
  }

  getPrioriteBadgeClass(urgence: Urgence): string {
    return this.urgenceService.getPrioriteBadgeClass(urgence);
  }

  getFilialeName(filialeId: string): string {
    const filiale = this.filiales.find(f => f.publicId === filialeId);
    return filiale ? filiale.nom : filialeId;
  }

  isUrgent(urgence: Urgence): boolean {
    return urgence.priorite === 'URGENT';
  }

  isCloturee(urgence: Urgence): boolean {
    return urgence.etat === 'CLOTURE';
  }

  // ==================== PAGINATION ====================

  private updatePagination(): void {
    const startIndex = this.currentPage * this.pageSize;
    const endIndex = Math.min(startIndex + this.pageSize, this.filteredUrgences.length);
    this.paginatedUrgences = this.filteredUrgences.slice(startIndex, endIndex);
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.pageSize = Number(this.pageSize);
    this.updatePagination();
  }

  goToPage(page: number | string): void {
    if (typeof page === 'number' && page >= 0 && page < this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  goToFirstPage(): void {
    this.goToPage(0);
  }

  goToLastPage(): void {
    this.goToPage(this.totalPages - 1);
  }

  goToPreviousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  goToNextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  getPages(): (number | string)[] {
    const pages: (number | string)[] = [];
    const maxPagesToShow = 5;

    if (this.totalPages <= maxPagesToShow) {
      for (let i = 0; i < this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let start = Math.max(0, this.currentPage - 2);
      let end = Math.min(this.totalPages - 1, start + maxPagesToShow - 1);

      if (end - start + 1 < maxPagesToShow) {
        start = Math.max(0, end - maxPagesToShow + 1);
      }

      if (start > 0) {
        pages.push(0);
        if (start > 1) pages.push('...');
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < this.totalPages - 1) {
        if (end < this.totalPages - 2) pages.push('...');
        pages.push(this.totalPages - 1);
      }
    }

    return pages;
  }

  getDisplayPageNumber(page: number | string): string {
    if (typeof page === 'number') {
      return (page + 1).toString();
    }
    return page;
  }

  getCurrentDisplayPage(): number {
    return this.currentPage + 1;
  }

  // ==================== HELPERS ====================

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  canCloturer(urgence: Urgence): boolean {
    const currentUser = this.authService.getCurrentUser();
    const userRole = this.authService.getUserRole();

    return urgence.etat === 'OUVERT' &&
      (userRole === 'ADMIN' || userRole === 'CE' || currentUser?.filiale === urgence.filiale);
  }

  canEditDelete(urgence: Urgence): boolean {
    const currentUser = this.authService.getCurrentUser();
    const userRole = this.authService.getUserRole();

    if (userRole === 'ADMIN' || userRole === 'CE') {
      return urgence.etat === 'OUVERT';
    }

    return currentUser?.filiale === urgence.filiale && urgence.etat === 'OUVERT';
  }

  refreshData(): void {
    this.loadUrgences();
  }






  // Pour la CRÉATION (plusieurs acteurs)
toggleActeur(acteurId: string): void {
  const acteursControl = this.urgenceForm.get('acteurs');
  const currentActeurs = acteursControl?.value || [];

  const index = currentActeurs.indexOf(acteurId);
  if (index === -1) {
    currentActeurs.push(acteurId);
  } else {
    currentActeurs.splice(index, 1);
  }

  acteursControl?.setValue(currentActeurs);
  acteursControl?.markAsTouched();
}

// Vérifier si un acteur est sélectionné pour la CRÉATION
isActeurSelected(acteurId: string): boolean {
  const currentActeurs = this.urgenceForm.get('acteurs')?.value || [];
  return currentActeurs.includes(acteurId);
}

// Pour la MODIFICATION (un seul acteur)
toggleActeurModification(acteurId: string): void {
  const currentActeurId = this.urgenceForm.get('acteurId')?.value;
  
  if (currentActeurId === acteurId) {
    this.urgenceForm.patchValue({ acteurId: '' });
  } else {
    this.urgenceForm.patchValue({ acteurId: acteurId });
  }
  
  this.urgenceForm.get('acteurId')?.markAsTouched();
}

// Vérifier si un acteur est sélectionné pour la MODIFICATION
isActeurSelectedModification(acteurId: string): boolean {
  return this.urgenceForm.get('acteurId')?.value === acteurId;
}
}
