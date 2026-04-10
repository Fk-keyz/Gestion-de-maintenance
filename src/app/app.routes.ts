import { AnnulerComponent } from './LOGICIEL/PAGES/annuler/annuler.component';
import { Routes } from '@angular/router';

import { AccueilComponent } from './LOGICIEL/PAGES/accueil/accueil.component';
import { LoginComponent } from './LOGICIEL/PAGES/Auth/login/login.component';
import { DashboardComponent } from './LOGICIEL/PAGES/dashboard/dashboard.component';
import { PrestationComponent } from './LOGICIEL/PAGES/prestation/prestation.component';
import { FilialComponent } from './LOGICIEL/PAGES/filial/filial.component';
import { ClientComponent } from './LOGICIEL/PAGES/client/client.component';
import { RapportComponent } from './LOGICIEL/PAGES/rapport/rapport.component';
import { AgenceComponent } from './LOGICIEL/PAGES/agence/agence.component';
import { SolutionComponent } from './LOGICIEL/PAGES/solution/solution.component';
import { VilleComponent } from './LOGICIEL/PAGES/ville/ville.component';
import { PaysComponent } from './LOGICIEL/PAGES/pays/pays.component';
import { TypeComponent } from './LOGICIEL/PAGES/type/type.component';
import { AccessDeniedComponent } from './LOGICIEL/PAGES/access-denied/access-denied.component';
import { AuthGuard } from './LOGICIEL/PAGES/Auth/auth.guard';
import { PermissionGuard } from './LOGICIEL/PAGES/Auth/login/permission.guard';
import { RoleGuard } from './LOGICIEL/PAGES/Auth/role.guard';
import { SignUPComponent } from './LOGICIEL/PAGES/sign-up/sign-up.component';
import { ProfileComponent } from './LOGICIEL/PAGES/profile/profile.component';
import { ActeurComponent } from './LOGICIEL/PAGES/acteur/acteur.component';
import { CategoriePrestationComponent } from './LOGICIEL/PAGES/categorie-prestation/categorie-prestation.component';
import { StatutsComponent } from './LOGICIEL/PAGES/statuts/statuts.component';
import { BesoinComponent } from './LOGICIEL/PAGES/besoin/besoin.component';
import { TypeRapportComponent } from './LOGICIEL/PAGES/type-rapport/type-rapport.component';
import { UrgenceComponent } from './LOGICIEL/PAGES/urgence/urgence.component';
import { ADurgenceComponent } from './LOGICIEL/PAGES/adurgence/adurgence.component';
import { ChangePasswordComponent } from './LOGICIEL/PAGES/change-password/change-password.component';
import { ActivateAccountComponent } from './LOGICIEL/PAGES/activate-account/activate-account.component';
import { RealisationComponent } from './LOGICIEL/PAGES/realisation/realisation.component';
import { RoleManagementComponent } from './LOGICIEL/PermissionsRoles/role-management/role-management.component';
import { EmailConfigurationComponent } from './LOGICIEL/EmailConfiguration/email-configuration/email-configuration.component';

export const routes: Routes = [
  // =====================
  // AUTH
  // =====================
  {
    path: 'login',
    component: LoginComponent,
    data: { title: 'Connexion' }
  },
  /*
  {
    path: 'change/:id',
    component: ChangePasswordComponent,
    data: { title: 'updatePass' }
  },
*/

  {
    path: 'activate/:uid',
    component: ActivateAccountComponent,
    data: { title: 'Activation de compte' }
  },

  //{
  //path: 'compte-desactive',
  //component: CompteDesactiveComponent,
  //data: { title: 'Compte Désactivé' }
  // },

  // =====================
  // APP PROTÉGÉE
  // =====================
  {
    path: 'accueil',
    component: AccueilComponent,
    canActivate: [AuthGuard],
    data: { title: 'Tableau de Bord' },
    children: [
      // Access denied INTERNE
      {
        path: 'access-denied',
        component: AccessDeniedComponent,
        data: { title: 'Accès Refusé', breadcrumb: 'Accès Refusé' }
      },

      // Redirection par défaut
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },

      // =====================
      // DASHBOARD
      // =====================
      {
        path: 'dashboard',
        component: DashboardComponent,
        data: {
          title: 'Tableau de Bord',
          breadcrumb: 'Tableau de Bord',
          permissions: ['view_dashboard'] // Permissions spécifiques
        }
      },

      // =====================
      // PROFIL & PARAMÈTRES
      // =====================
      /*{
        path: 'profil',
        component: ProfilComponent,
        data: { 
          title: 'Mon Profil',
          breadcrumb: 'Mon Profil',
          permissions: ['view_dashboard'] // Accessible à tous les utilisateurs authentifiés
        }
      },

      {
        path: 'parametre',
        component: ParametreComponent,
        data: { 
          title: 'Paramètres',
          breadcrumb: 'Paramètres',
          permissions: ['view_dashboard']
        }
      },*/


      {
        path: 'profile',
        component: ProfileComponent,
        canActivate: [RoleGuard, PermissionGuard], // Combinaison des guards
        data: {
          title: 'Gestion des profile',
          breadcrumb: 'Profile',
          roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
          permissions: ['manage_profile']
        }
      },


      // =====================
      // ORGANISATION
      // =====================
      {
        path: 'filial',
        component: FilialComponent,
        canActivate: [RoleGuard, PermissionGuard], // Combinaison des guards
        data: {
          title: 'Gestion des Filiales',
          breadcrumb: 'Filiales',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_filiales']
        }
      },


      {
        path: 'utilisateur',
        component: SignUPComponent,
        canActivate: [RoleGuard, PermissionGuard], // Combinaison des guards
        data: {
          title: 'Gestion des Utilisateurs',
          breadcrumb: 'Utilisateurs',
          roles: ['ADMIN','DSL'],
          permissions: ['manage_users']
        }
      },

       {
        path: 'email',
        component: EmailConfigurationComponent,
        canActivate: [RoleGuard, PermissionGuard], // Combinaison des guards
        data: {
          title: 'Configuration de Email',
          breadcrumb: 'Email',
          roles: ['ADMIN'],
          permissions: ['manage_mails']
        }
      },


      {
        path: 'client',
        component: ClientComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des SFD',
          breadcrumb: 'SFD',
          roles: ['ADMIN', 'DGAP', 'CE', 'DSL'],
          permissions: ['manage_sfd']
        }
      },
      {
        path: 'agence',
        component: AgenceComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Agences',
          breadcrumb: 'Agences',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_agences']
        }
      },

      // =====================
      // ACTIVITÉS
      // =====================
      {
        path: 'planification',
        component: PrestationComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Planning d\'Activité',
          breadcrumb: 'Planning d\'Activité',
          roles: ['ADMIN', 'CE', 'DSL', 'SUPPORT', 'DGAP'],
          permissions: ['manage_prestations']
        }
      },

      // =====================
      // PARAMÉTRAGE
      // =====================
      {
        path: 'solution',
        component: SolutionComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Solutions',
          breadcrumb: 'Nos Produits',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_parameters']
        }
      },
      {
        path: 'ville',
        component: VilleComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Villes',
          breadcrumb: 'Villes',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_villes']
        }
      },


      {
        path: 'typeRapport',
        component: TypeRapportComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des TypeRapport',
          breadcrumb: 'TypeRapports',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_typeRapports']
        }
      },
      {
        path: 'pays',
        component: PaysComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Pays',
          breadcrumb: 'Pays',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_pays']
        }
      },
      {
        path: 'type',
        component: TypeComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Types de Prestation',
          breadcrumb: 'Type de Prestation',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_types']
        }
      },

      {
        path: 'categorie',
        component: CategoriePrestationComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des categories',
          breadcrumb: 'Categories',
          roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
          permissions: ['manage_categories']
        }
      },
      {
        path: 'acteur',
        component: ActeurComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Acteurs',
          breadcrumb: 'Acteurs',
          roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
          permissions: ['manage_acteurs']
        }
      },

      {
        path: 'statut',
        component: StatutsComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des statuts',
          breadcrumb: 'Statuts',
          roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'USER', 'SUPPORT'],
          permissions: ['manage_statuts']
        }
      },




      // =====================
      // RAPPORTS
      // =====================
      {
        path: 'rapport',
        component: RapportComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Rapports',
          breadcrumb: 'Rapports',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['view_reports']
        }
      },

      {
        path: 'annuler',
        component: AnnulerComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Annulers',
          breadcrumb: 'Annulers',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['view_annulers']
        }
      },

      {
        path: 'realisation',
        component: RealisationComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'realisations',
          breadcrumb: 'Realisations',
          roles: ['ADMIN', 'DGAP', 'DSL', 'CE', 'SUPPORT'],
          permissions: ['view_realisations']
        }
      },



      // =====================
      // Besoin Urgent
      // =====================
      {
        path: 'Besoins',
        component: UrgenceComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'urgences',
          breadcrumb: 'Urgences',
          roles: ['ADMIN', 'CE','DSL','DGAP','USER','SUPPORT'],
          permissions: ['manage_urgences']
        }
      },

      {
        path: 'adurgence',
        component: ADurgenceComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'adurgences',
          breadcrumb: 'Adurgences',
          roles: ['ADMIN', 'DGAP', 'DSL'],
          permissions: ['manage_adurgences']
        }
      },


      {
        path: 'roles',
        component: RoleManagementComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Rôles',
          breadcrumb: 'Rôles',
          roles: ['ADMIN'],
          permissions: ['manage_roles']
        }
      }



      // =====================
      // SÉCURITÉ (à ajouter plus tard)
      // =====================
      /*
      {
        path: 'permission',
        component: PermissionComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Permissions',
          breadcrumb: 'Permissions',
          roles: ['ADMIN'],
          permissions: ['manage_permissions']
        }
      },
      {
        path: 'notification',
        component: NotificationComponent,
        canActivate: [RoleGuard, PermissionGuard],
        data: {
          title: 'Gestion des Notifications',
          breadcrumb: 'Notifications',
          roles: ['ADMIN'],
          permissions: ['manage_notifications']
        }
      }
      */
    ]
  },

  // =====================
  // FALLBACKS
  // =====================
  {
    path: '',
    redirectTo: '/login',
    pathMatch: 'full'
  },
  {
    path: '',
    redirectTo: '/activate/:uid',
    pathMatch: 'full',
  }
];