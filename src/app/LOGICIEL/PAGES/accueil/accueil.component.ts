import { CommonModule } from '@angular/common';
import { Component, OnInit, AfterViewInit, OnDestroy, HostListener } from '@angular/core';
import { RouterModule, Router, Event, NavigationEnd } from '@angular/router';

import { TitleCasePipe } from '@angular/common';
import { AuthService } from '../Auth/auth.service';
import { TokenService } from '../Auth/token.service';

@Component({
  selector: 'app-accueil',
  standalone: true,
  imports: [RouterModule, CommonModule],
  templateUrl: './accueil.component.html',
  styleUrls: ['./accueil.component.css']
})
export class AccueilComponent implements OnInit, AfterViewInit, OnDestroy {
  // 🔹 Propriétés utilisateur
  userRole: string = '';
  userName: string = '';
  userEmail: string = '';
  isAuthenticated: boolean = false;
  isUserEnabled: boolean = true;
  userPermissions: string[] = [];
    isBesoinDropdownOpen: boolean = false;
      isPlanificationDropdownOpen: boolean = false;


  

  // 🔹 Propriétés UI
  isSidebarCollapsed: boolean = false;
  isMobileMenuOpen: boolean = false;
  isProfileMenuOpen: boolean = false;
  isNotificationsMenuOpen: boolean = false;
  isDropdownOpen = {
    parametrage: false,
    roles: false
  };

  // 🔹 Dates
  today = new Date();
  currentYear = this.today.getFullYear();

  // 🔹 Notifications
  notifications = [
    { id: 1, title: 'Nouvelle prestation', message: 'Une nouvelle prestation a été ajoutée', time: '5 min', read: false, icon: 'fas fa-calendar-plus', color: 'primary' },
    { id: 2, title: 'Rapport mensuel', message: 'Votre rapport est prêt', time: '1 heure', read: false, icon: 'fas fa-chart-bar', color: 'success' },
    { id: 3, title: 'Utilisateur ajouté', message: 'Un nouvel utilisateur a été créé', time: '2 heures', read: true, icon: 'fas fa-user-plus', color: 'info' }
  ];

  unreadNotifications = this.notifications.filter(n => !n.read).length;

  // 🔹 Handler pour click outside
  private clickOutsideHandler = (event: MouseEvent) => this.handleClickOutside(event);

  constructor(
    public authService: AuthService,
    private tokenService: TokenService,
    public router: Router
  ) { }

  ngOnInit(): void {
    console.log('🔄 Initialisation du composant Accueil');

    // Appeler le debug du service Auth
    this.authService.debugAuth();

    // Vérifier d'abord l'authentification
    this.checkAuthentication();

    if (this.isAuthenticated) {
      this.loadUserInfo();
      this.setupRouterEvents();
      this.initSidebarToggle();
      this.checkScreenSize();
    }
  }

  ngAfterViewInit(): void {
    document.addEventListener('click', this.clickOutsideHandler as EventListener);
  }

  ngOnDestroy(): void {
    document.removeEventListener('click', this.clickOutsideHandler as EventListener);
  }

  // 🔹 Vérifier l'authentification avant de charger les infos
  private checkAuthentication(): void {
    console.log('🔐 Vérification de l\'authentification...');

    this.isAuthenticated = this.authService.isAuthenticated();
    console.log('   - isAuthenticated:', this.isAuthenticated);

    if (!this.isAuthenticated) {
      console.warn('❌ Non authentifié - Redirection vers login');
      const currentUrl = this.router.url;
      const returnUrl = currentUrl !== '/login' ? currentUrl : '/accueil/dashboard';
      this.router.navigate(['/login'], { queryParams: { returnUrl } });
      return;
    }

    console.log('✅ Authentifié');
  }

  // 🔹 Méthode pour charger les infos utilisateur - CORRIGÉE
  private loadUserInfo(): void {
    console.log('🔍 Chargement des informations utilisateur...');

    // Récupérer l'utilisateur depuis le service
    const currentUser = this.authService.getCurrentUser();
    console.log('   - Utilisateur du service:', currentUser);

    // Vérifier si l'utilisateur existe
    if (!currentUser) {
      console.error('❌ Aucun utilisateur trouvé dans le service');
      console.warn('⚠️ Tentative de récupération depuis localStorage...');

      // Essayer de récupérer depuis localStorage
      const storedUser = localStorage.getItem('auth_user');
      if (storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser);
          console.log('   - Utilisateur depuis localStorage:', parsedUser);
          this.initializeUser(parsedUser);
          return;
        } catch (error) {
          console.error('   - Erreur de parsing JSON:', error);
        }
      }

      console.error('❌ Impossible de récupérer l\'utilisateur');
      console.warn('⚠️ Utilisation des informations minimales');
      this.initializeMinimalUserInfo();
      return;
    }

    // Initialiser avec l'utilisateur récupéré
    this.initializeUser(currentUser);
  }

  // 🔹 Initialiser l'utilisateur avec ses données - CORRIGÉE
  private initializeUser(user: any): void {
    console.log('✅ Initialisation de l\'utilisateur:', user);

    // 🔥 CORRECTION IMPORTANTE : Utiliser les méthodes d'AuthService pour le rôle
    this.userRole = this.authService.getUserRole(); // Cette méthode extrait correctement le rôle

    // 🔥 CORRECTION : Utiliser getUserName() qui gère déjà le cas ADMIN
    this.userName = this.authService.getUserName();

    this.userEmail = user.email || '';

    // Gérer les différents noms de propriété pour "activé"
    this.isUserEnabled = !(user.enabled === false ||
      user.enable === false ||
      user.actif === false ||
      user.active === false);

    console.log('📋 Propriétés définies:');
    console.log('   - Rôle (via authService.getUserRole()):', this.userRole);
    console.log('   - Nom (via authService.getUserName()):', this.userName);
    console.log('   - Email:', this.userEmail);
    console.log('   - Activé:', this.isUserEnabled);
    console.log('   - ID:', user.id);
    console.log('   - Username:', user.username);
    console.log('   - User.roles:', user.roles);
    console.log('   - User.role:', user.role);

    // 🔥 CORRECTION : Si le rôle est toujours USER mais que c'est l'admin, forcer ADMIN
    if ((user.username === 'admin' || user.id === 0) && this.userRole === 'USER') {
      console.log('⚠️ Correction : L\'utilisateur admin a le mauvais rôle, forcer ADMIN');
      this.userRole = 'ADMIN';
      this.userName = 'Administrateur';
      console.log('   - Rôle corrigé:', this.userRole);
      console.log('   - Nom corrigé:', this.userName);
    }

    // Vérifier si le compte est activé
    if (!this.isUserEnabled) {
      console.warn('⚠️ Compte utilisateur désactivé');
      this.router.navigate(['/compte-desactive']);
    }
  }

  // 🔹 Initialiser les informations minimales de l'utilisateur
  private initializeMinimalUserInfo(): void {
    console.log('⚠️ Utilisation des informations minimales');

    this.userRole = this.authService.getUserRole() || 'USER';
    this.userName = this.authService.getUserName() || 'Utilisateur';
    this.userEmail = '';
    this.isUserEnabled = true;

    console.log('   - Rôle (authService.getUserRole()):', this.userRole);
    console.log('   - Nom (authService.getUserName()):', this.userName);
  }

  private setupRouterEvents(): void {
    this.router.events.subscribe((event: Event) => {
      if (event instanceof NavigationEnd) {
        console.log('🔗 Navigation vers:', event.url);
        this.closeAllMenus();
      }
    });
  }

  // 🔹 Méthodes pour gérer les dropdowns
  toggleDropdown(dropdownName: 'parametrage' | 'roles', event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const other = dropdownName === 'parametrage' ? 'roles'  : 'parametrage';

    if (this.isDropdownOpen[other]) {
      this.isDropdownOpen[other] = false;
    }

    this.isDropdownOpen[dropdownName] = !this.isDropdownOpen[dropdownName];
  }

  onDropdownLinkClick(): void {
    this.isDropdownOpen.parametrage = false;
    this.isDropdownOpen.roles = false;
    this.isBesoinDropdownOpen = false;
    this.isPlanificationDropdownOpen = false; // Ajouter cette ligne
    this.closeAllMenus();
  }

    togglePlanificationDropdown(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    
    // Fermer les autres dropdowns
    this.isDropdownOpen.parametrage = false;
    this.isDropdownOpen.roles = false;
    this.isBesoinDropdownOpen = false;
    
    // Basculer l'état du dropdown de planification
    this.isPlanificationDropdownOpen = !this.isPlanificationDropdownOpen;
  }

  // 🔹 Vérification des permissions pour le menu filtré
getFilteredMenuItems() {
  const menuItems = [
    // Tableau de bord - toujours visible
    {
      path: '/accueil/dashboard',
      icon: 'fas fa-home',
      label: 'Tableau de bord',
      menuKey: 'dashboard',
      badge: null
    },

    // =====================
    // ORGANISATION
    // =====================
    {
      path: '/accueil/filial',
      icon: 'fas fa-building',
      label: 'Filiales',
      menuKey: 'filiales',
      badge: null
    },
    {
      path: '/accueil/client',
      icon: 'fas fa-users',
      label: 'SFD',
      menuKey: 'sfd',
      badge: null
    },
    {
      path: '/accueil/agence',
      icon: 'fas fa-map-marker-alt',
      label: 'Agences',
      menuKey: 'agences',
      badge: null
    },

    // =====================
    // GESTION DE PLANIFICATION (DROPDOWN)
    // =====================
    {
      path: null, // Pas de chemin direct car c'est un parent
      icon: 'fas fa-calendar-check',
      label: 'Gestion de Planification',
      menuKey: 'planification',
      badge: null,
      children: [
        {
          path: '/accueil/planification',
          icon: 'fas fa-calendar-alt',
          label: 'Planifications',
          menuKey: 'planning',
          badge: { count: 3, type: 'warning' }
        },
        {
          path: '/accueil/realisation',
          icon: 'fas fa-trophy',
          label: 'Réalisations',
          menuKey: 'Realisations',
          badge: null
        },
        {
          path: '/accueil/annuler',
          icon: 'fas fa-trash',
          label: 'Planifications Supprimées',
          menuKey: 'annulers',
          badge: null
        }
      ]
    },

    // =====================
    // GESTION DES BESOIN (DROPDOWN)
    // =====================
    {
      path: null, // Pas de chemin direct car c'est un parent
      icon: 'fas fa-exclamation-triangle',
      label: 'Gestion des Besoin',
      menuKey: 'besoin',
      badge: null,
      children: [
        {
          path: '/accueil/Besoins', // Notez le 'B' majuscule comme dans votre route
          icon: 'fas fa-clipboard-list',
          label: 'Ajout de Besoins',
          menuKey: 'urgence',
          badge: null
        },
        {
          path: '/accueil/adurgence',
          icon: 'fas fa-circle-exclamation',
          label: 'Tableau de Bord Urgence',
          menuKey: 'adurgence',
          badge: null
        }
      ]
    },

    // =====================
    // PARAMÉTRAGE (Menu simple)
    // =====================
    {
      path: '/accueil/solution',
      icon: 'fas fa-cogs',
      label: 'Paramétrage',
      menuKey: 'parametrage',
      badge: null
    },

    // =====================
    // RAPPORTS
    // =====================
    {
      path: '/accueil/rapport',
      icon: 'fas fa-chart-bar',
      label: 'Rapports',
      menuKey: 'rapports',
      badge: null
    },

    // =====================
    // PARAMÉTRAGES GÉNÉRAUX
    // =====================
    {
      path: '/accueil/ville',
      icon: 'fas fa-city',
      label: 'Villes',
      menuKey: 'villes',
      badge: null
    },
    {
      path: '/accueil/pays',
      icon: 'fas fa-globe',
      label: 'Pays',
      menuKey: 'pays',
      badge: null
    },
    {
      path: '/accueil/type',
      icon: 'fas fa-tags',
      label: 'Types',
      menuKey: 'types',
      badge: null
    },
    {
      path: '/accueil/categorie',
      icon: 'fas fa-tags',
      label: 'Catégories',
      menuKey: 'categories',
      badge: null
    },
    {
      path: '/accueil/acteur',
      icon: 'fas fa-user-tie',
      label: 'Acteurs',
      menuKey: 'acteurs',
      badge: null
    },
    {
      path: '/accueil/statut',
      icon: 'fas fa-flag',
      label: 'Statuts',
      menuKey: 'statuts',
      badge: null
    },
    {
      path: '/accueil/typeRapport',
      icon: 'fas fa-file-alt',
      label: 'Types de Rapport',
      menuKey: 'typeRapports',
      badge: null
    },

    // =====================
    // GESTION DES UTILISATEURS
    // =====================
    {
      path: '/accueil/utilisateur',
      icon: 'fas fa-users-cog',
      label: 'Utilisateurs',
      menuKey: 'utilisateurs',
      badge: null
    },
    {
      path: '/accueil/profile',
      icon: 'fas fa-id-card',
      label: 'Profils',
      menuKey: 'profiles',
      badge: null
    },
    {
      path: '/accueil/email',
      icon: 'fas fa-envelope',
      label: 'Configuration Email',
      menuKey: 'email',
      badge: null
    },
    {
      path: '/accueil/roles',
      icon: 'fas fa-user-shield',
      label: 'Gestion des Rôles',
      menuKey: 'roles',
      badge: null
    }
  ];

  // Filtrer les éléments du menu en fonction des permissions
  return menuItems.filter(item => {
    // Le dashboard est toujours accessible
    if (item.menuKey === 'dashboard') return true;
    
    // Si l'item a des enfants (dropdown parent)
    if (item.children) {
      // Filtrer les enfants pour ne garder que ceux accessibles
      item.children = item.children.filter(child => this.canAccessMenu(child.menuKey));
      // Ne garder le parent que s'il a au moins un enfant accessible
      return item.children.length > 0;
    }
    
    // Pour les items simples, vérifier l'accès normal
    return this.canAccessMenu(item.menuKey);
  });
}

  // 🔹 Getters pour l'affichage
  getUserDisplayName(): string {
    // Si c'est ADMIN mais le nom est "Utilisateur", utiliser "Administrateur"
    if (this.userRole === 'ADMIN' && (this.userName === 'Utilisateur' || this.userName === 'user' || this.userName === 'admin')) {
      return 'Administrateur';
    }
    return this.userName || 'Utilisateur';
  }

  getUserRoleDisplay(): string {
    const roleTranslations: { [key: string]: string } = {
      'ADMIN': 'Administrateur',
      'SUPER_ADMIN': 'Super Administrateur',
      'DGAP': 'Directeur Général Adjoint',
      'DSL': 'Directeur Support Logiciel',
      'CE': 'Chargé d\'Exploitation',
      'USER': 'Utilisateur',
      'ROLE_ADMIN': 'Administrateur',
      'ROLE_DGAP': 'Directeur Général Adjoint',
      'ROLE_DSL': 'Directeur Support Logiciel',
      'ROLE_CE': 'Chargé d\'Exploitation',
      'ROLE_USER': 'Utilisateur'

    };

    const displayRole = roleTranslations[this.userRole] || this.userRole;
    console.log('🎯 Affichage rôle:', {
      originalRole: this.userRole,
      displayRole: displayRole
    });

    return displayRole;
  }


  // Ajouter cette méthode pour gérer le dropdown des besoins
  toggleBesoinDropdown(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    
    // Fermer les autres dropdowns si nécessaire
    this.isDropdownOpen.parametrage = false;
    this.isDropdownOpen.roles = false;
    
    // Basculer l'état du dropdown des besoins
    this.isBesoinDropdownOpen = !this.isBesoinDropdownOpen;
  }


  getUserAvatar(): string {
    const colors = ['primary', 'success', 'danger', 'warning', 'info', 'secondary'];
    const name = this.getUserDisplayName();
    const index = name.charCodeAt(0) % colors.length;
    return colors[index];
  }

  // 🔹 Vérifier si on est sur la page dashboard
  isDashboardPage(): boolean {
    const currentUrl = this.router.url;
    const isDashboard = currentUrl === '/accueil/dashboard' ||
      currentUrl === '/accueil' ||
      currentUrl === '/accueil/' ||
      currentUrl.includes('/accueil/dashboard/');

    console.log('📍 Vérification page dashboard:', { url: currentUrl, isDashboard });
    return isDashboard;
  }

  // 🔹 Méthode pour obtenir le titre de la page
  getCurrentPageTitle(): string {
    const url = this.router.url;

    // Titres spécifiques pour chaque route
    const pageTitles: { [key: string]: string } = {
      '/accueil/dashboard': 'Tableau de bord',
      '/accueil/filial': 'Filiales',
      '/accueil/client': 'SFD/IMF',
      '/accueil/agence': 'Agences',
      '/accueil/prestation': 'Planning d\'activité',
      '/accueil/solution': 'Nos Produits',
      '/accueil/ville': 'Villes',
      '/accueil/pays': 'Pays',
      '/accueil/type': 'Types de prestation',
      '/accueil/rapport': 'Rapports',
      '/accueil/permission': 'Permissions',
      '/accueil/notification': 'Notifications',
      '/accueil/profil': 'Mon Profil',
      '/accueil/parametre': 'Paramètres',
      '/accueil/categorie': 'Catégorie',
      '/accueil/statut': 'Statut',
      '/accueil/acteur': 'Acteur',



    };

    // Récupérer le titre ou utiliser une valeur par défaut
    const title = pageTitles[url];
    if (title) {
      return title;
    }

    // Pour les URLs avec des paramètres (comme /accueil/filial/1)
    for (const [route, routeTitle] of Object.entries(pageTitles)) {
      if (url.startsWith(route + '/') || url === route) {
        return routeTitle;
      }
    }

    // Par défaut
    const parts = url.split('/');
    const lastPart = parts[parts.length - 1];
    const titleCasePipe = new TitleCasePipe();
    return titleCasePipe.transform(lastPart) || 'Tableau de bord';
  }

  // 🔹 Méthodes pour la sidebar
  toggleSidebar(): void {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    if (typeof window !== 'undefined') {
      localStorage.setItem('sidebar-collapsed', this.isSidebarCollapsed.toString());
    }
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }

  // 🔹 Méthodes pour les dropdowns
  toggleProfileMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isProfileMenuOpen = !this.isProfileMenuOpen;
    if (this.isProfileMenuOpen) {
      this.isNotificationsMenuOpen = false;
    }
  }

  toggleNotificationsMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isNotificationsMenuOpen = !this.isNotificationsMenuOpen;
    if (this.isNotificationsMenuOpen) {
      this.isProfileMenuOpen = false;
      this.markAllNotificationsAsRead();
    }
  }

  markAllNotificationsAsRead(): void {
    this.notifications.forEach(notification => notification.read = true);
    this.unreadNotifications = 0;
  }

  // Modifier la méthode handleClickOutside pour inclure le nouveau dropdown
  private handleClickOutside(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    if (!target.closest('.profile-dropdown') && !target.closest('.notifications-dropdown')) {
      this.isProfileMenuOpen = false;
      this.isNotificationsMenuOpen = false;
    }

    if (!target.closest('.dropdown')) {
      this.isDropdownOpen.parametrage = false;
      this.isDropdownOpen.roles = false;
    }

    // Vérification pour les deux dropdowns personnalisés
    if (!target.closest('.nav-item')) {
      this.isBesoinDropdownOpen = false;
      this.isPlanificationDropdownOpen = false;
    } else {
      // Vérification plus précise pour éviter les fermetures intempestives
      const besoinDropdown = target.closest('[class*="besoin"]');
      const planificationDropdown = target.closest('[class*="planification"]');
      
      if (!besoinDropdown && !target.closest('a[href="#"][class*="nav-link"]')) {
        // Ne fermer que si on clique ailleurs
      }
    }
  }

  // Modifier la méthode closeAllMenus
  closeAllMenus(): void {
    this.isProfileMenuOpen = false;
    this.isNotificationsMenuOpen = false;
    this.isMobileMenuOpen = false;
    this.isDropdownOpen.parametrage = false;
    this.isDropdownOpen.roles = false;
    this.isBesoinDropdownOpen = false;
    this.isPlanificationDropdownOpen = false; // Ajouter cette ligne
  }

  // 🔹 Navigation
  navigateTo(path: string): void {
    this.router.navigate([path]);
    this.closeAllMenus();
  }

  // 🔹 Déconnexion
  logout(): void {
    console.log('🚪 Déconnexion en cours...');
    this.authService.logout();
  }

  // 🔹 Vérifications de rôle et permissions
  hasRole(role: string): boolean {
    const hasRole = this.authService.hasRole(role);
    console.log(`🔍 hasRole(${role}): ${hasRole} (userRole: ${this.userRole})`);
    return hasRole;
  }

  hasAnyRole(roles: string[]): boolean {
    const hasAny = this.authService.hasAnyRole(roles);
    console.log(`🔍 hasAnyRole(${roles}): ${hasAny} (userRole: ${this.userRole})`);
    return hasAny;
  }

  canAccessMenu(menu: string): boolean {
    const canAccess = this.authService.canAccessMenu(menu);
    console.log(`🔍 canAccessMenu(${menu}): ${canAccess} (userRole: ${this.userRole})`);
    return canAccess;
  }

  // 🔹 Initialisation de la sidebar
  private initSidebarToggle(): void {
    if (typeof window !== 'undefined') {
      const savedState = localStorage.getItem('sidebar-collapsed');
      this.isSidebarCollapsed = savedState === 'true';
    }
  }

  // 🔹 Gestion responsive
  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.checkScreenSize();
  }

  private checkScreenSize(): void {
    if (typeof window !== 'undefined') {
      if (window.innerWidth < 768) {
        this.isSidebarCollapsed = true;
      }
    }
  }

  // 🔹 Méthode pour accéder au profil
  goToProfile(): void {
    this.router.navigate(['/accueil/profil']);
    this.closeAllMenus();
  }

  // 🔹 Méthode pour accéder aux paramètres
  goToSettings(): void {
    this.router.navigate(['/accueil/parametre']);
    this.closeAllMenus();
  }

  // 🔹 Méthode pour gérer les notifications
  onNotificationClick(notificationId: number): void {
    console.log('🔔 Notification cliquée:', notificationId);
    const notification = this.notifications.find(n => n.id === notificationId);
    if (notification && !notification.read) {
      notification.read = true;
      this.unreadNotifications--;
    }
    this.closeAllMenus();
  }

  // 🔹 Méthode pour formater la date
  getCurrentDate(): string {
    return this.today.toLocaleDateString('fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // 🔹 Méthode pour sécuriser l'accès au badge
  getBadgeCount(item: any): number {
    return item.badge?.count || 0;
  }

  // 🔹 Debug method améliorée
  debugUserInfo(): void {
    console.log('=== DEBUG USER INFO ===');
    console.log('1. Authentifié:', this.isAuthenticated);
    console.log('2. Rôle (userRole):', this.userRole);
    console.log('3. Rôle (authService.getUserRole()):', this.authService.getUserRole());
    console.log('4. Nom (userName):', this.userName);
    console.log('5. Nom (authService.getUserName()):', this.authService.getUserName());
    console.log('6. Email:', this.userEmail);
    console.log('7. Activé:', this.isUserEnabled);
    console.log('8. Token présent:', !!this.tokenService.getToken());

    // Vérifier localStorage directement
    console.log('9. LocalStorage:');
    console.log('   - auth_token:', localStorage.getItem('auth_token')?.substring(0, 20) + '...');
    const storedUser = localStorage.getItem('auth_user');
    console.log('   - auth_user:', storedUser);

    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        console.log('   - auth_user (parsed):', parsedUser);
        console.log('   - username:', parsedUser.username);
        console.log('   - roles:', parsedUser.roles);
        console.log('   - role:', parsedUser.role);
        console.log('   - id:', parsedUser.id);
      } catch (error) {
        console.error('   - Erreur de parsing:', error);
      }
    }

    // Vérifier l'état du service Auth
    console.log('10. AuthService:');
    console.log('   - isAuthenticated():', this.authService.isAuthenticated());
    const currentUser = this.authService.getCurrentUser();
    console.log('   - getCurrentUser():', currentUser);
    console.log('   - getUserRole():', this.authService.getUserRole());
    console.log('   - getUserName():', this.authService.getUserName());

    // Vérifier le token décodé
    const decodedToken = this.tokenService.decodeToken();
    console.log('11. Token décodé:', decodedToken);

    console.log('=== FIN DEBUG ===');
  }



  
}