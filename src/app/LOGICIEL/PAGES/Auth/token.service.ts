import { Injectable } from '@angular/core';
import { JwtHelperService } from '@auth0/angular-jwt';
import { User } from '../../Model/user';

@Injectable({
  providedIn: 'root'
})
export class TokenService {
  private readonly TOKEN_KEY = 'auth_token';
  private readonly REFRESH_TOKEN_KEY = 'refresh_token';
  private readonly USER_KEY = 'auth_user';
  private jwtHelper = new JwtHelperService();

  constructor() {
    console.log('🔧 TokenService initialisé');
  }

  // === VALIDATION FORMAT ===
  
  private isValidJWTFormat(token: string): boolean {
    try {
      if (!token || typeof token !== 'string' || token.trim().length < 10) {
        return false;
      }
      
      const parts = token.split('.');
      if (parts.length !== 3) {
        return false;
      }
      
      // Vérifier que c'est du base64 URL valide
      const base64UrlPattern = /^[A-Za-z0-9\-_]+$/;
      return parts.every(part => base64UrlPattern.test(part));
    } catch {
      return false;
    }
  }

  private safelyDecodeToken(token: string): any {
    try {
      if (!this.isValidJWTFormat(token)) {
        return null;
      }
      
      return this.jwtHelper.decodeToken(token);
    } catch (error) {
      console.error('❌ Erreur décodage sécurisé:', error);
      return null;
    }
  }

  // === TOKEN PRINCIPAL ===
  
  saveToken(token: string): void {
    try {
      if (!token || !this.isValidJWTFormat(token)) {
        console.error('❌ Token invalide, non sauvegardé');
        return;
      }
      
      localStorage.setItem(this.TOKEN_KEY, token);
      console.log('💾 Token sauvegardé');
    } catch (error) {
      console.error('❌ Erreur sauvegarde token:', error);
    }
  }

  getToken(): string | null {
    try {
      const token = localStorage.getItem(this.TOKEN_KEY);
      
      if (!token) {
        return null;
      }
      
      return token;
    } catch (error) {
      console.error('❌ Erreur récupération token:', error);
      return null;
    }
  }

  removeToken(): void {
    try {
      localStorage.removeItem(this.TOKEN_KEY);
      console.log('🗑️ Token supprimé');
    } catch (error) {
      console.error('❌ Erreur suppression token:', error);
    }
  }

  // === REFRESH TOKEN ===
  
  saveRefreshToken(refreshToken: string): void {
    try {
      localStorage.setItem(this.REFRESH_TOKEN_KEY, refreshToken);
      console.log('💾 Refresh Token sauvegardé');
    } catch (error) {
      console.error('❌ Erreur sauvegarde refresh token:', error);
    }
  }

  getRefreshToken(): string | null {
    try {
      return localStorage.getItem(this.REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('❌ Erreur récupération refresh token:', error);
      return null;
    }
  }

  removeRefreshToken(): void {
    try {
      localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('❌ Erreur suppression refresh token:', error);
    }
  }

  // === UTILISATEUR ===
  
  saveUser(user: User): void {
    try {
      if (!user || !user.username) {
        console.error('❌ Utilisateur invalide, non sauvegardé');
        return;
      }
      
      console.log('💾 Sauvegarde utilisateur:', user.username);
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    } catch (error) {
      console.error('❌ Erreur sauvegarde utilisateur:', error);
    }
  }

  getUser(): User | null {
    try {
      const userStr = localStorage.getItem(this.USER_KEY);
      if (!userStr) return null;
      
      const user = JSON.parse(userStr);
      
      // Validation de l'utilisateur
      if (!user.username) {
        console.warn('⚠️ Données utilisateur incomplètes');
        return null;
      }
      
      return {
        id: user.id || 0,
        publicId: user.publicId || user.id || '', // Ici l'UUID est dans le champ 'id'
        nom: user.nom || user.fullName || '',
        username: user.username,
        email: user.email || '',
        roles: user.roles || 'USER',
        enable: user.enable !== false,
        filiale: user.filiale || '',
        observation: user.observation || '',
        createdAt: user.createdAt ? new Date(user.createdAt) : undefined,
        lastModifiedAt: user.lastModifiedAt ? new Date(user.lastModifiedAt) : undefined
      };
    } catch (error) {
      console.error('❌ Erreur parsing user:', error);
      this.removeUser();
      return null;
    }
  }

  removeUser(): void {
    try {
      localStorage.removeItem(this.USER_KEY);
    } catch (error) {
      console.error('❌ Erreur suppression utilisateur:', error);
    }
  }

  // === VÉRIFICATION TOKEN (CORRIGÉE) ===
  
  isTokenExpired(): boolean {
    const token = this.getToken();
    
    if (!token) {
      return true;
    }
    
    try {
      // Utiliser JwtHelperService
      const isExpired = this.jwtHelper.isTokenExpired(token);
      
      if (isExpired) {
        console.log('⏰ Token expiré (via JwtHelper)');
      }
      
      return isExpired;
      
    } catch (error: any) {
      console.error('❌ Erreur vérification expiration (JwtHelper):', error.message);
      
      // Fallback: vérification manuelle
      return this.manualTokenExpiryCheck(token);
    }
  }

  private manualTokenExpiryCheck(token: string): boolean {
    try {
      const decoded = this.decodeToken();
      
      if (!decoded) {
        console.error('❌ Impossible de décoder le token');
        return true;
      }
      
      // Vérifier l'expiration
      if (!decoded.exp || typeof decoded.exp !== 'number') {
        console.error('❌ Token sans date d\'expiration valide');
        return true;
      }
      
      const expirationTime = decoded.exp * 1000;
      const currentTime = Date.now();
      const isExpired = expirationTime <= currentTime;
      
      if (isExpired) {
        console.log(`⏰ Token expiré le ${new Date(expirationTime).toLocaleString()}`);
      } else {
        const remainingMinutes = Math.round((expirationTime - currentTime) / (1000 * 60));
        console.log(`✅ Token valide, expire dans ${remainingMinutes} minutes`);
      }
      
      return isExpired;
      
    } catch (error) {
      console.error('❌ Erreur vérification manuelle expiration:', error);
      return true;
    }
  }

  // === MÉTHODES DE NETTOYAGE ===
  
  clearAll(): void {
    console.log('🧹 Nettoyage complet storage');
    try {
      this.removeToken();
      this.removeRefreshToken();
      this.removeUser();
    } catch (error) {
      console.error('❌ Erreur nettoyage complet:', error);
    }
  }

  clearAuthData(): void {
    console.log('🧹 Nettoyage données auth');
    try {
      this.removeToken();
      this.removeRefreshToken();
      this.removeUser();
    } catch (error) {
      console.error('❌ Erreur nettoyage données auth:', error);
    }
  }

  // === DÉCODAGE SÉCURISÉ ===
  
  decodeToken(): any {
    const token = this.getToken();
    
    if (!token) {
      return null;
    }
    
    try {
      const decoded = this.jwtHelper.decodeToken(token);
      
      // CORRECTION PRINCIPALE : Le token contient l'UUID dans 'id' et les infos utilisateur
      if (decoded) {
        // Récupérer les informations supplémentaires depuis le payload original
        const payload = JSON.parse(atob(token.split('.')[1]));
        
        return {
          ...decoded,
          // Champs spécifiques à votre API
          id: decoded.sub || payload.id || '', // Username ou UUID
          userId: payload.userId || 0, // ID numérique si présent
          fullName: payload.fullName || '',
          username: decoded.sub || payload.username || '',
          email: payload.email || '',
          roles: payload.roles || [],
          filiale: payload.filiale || '',
          enable: payload.enable !== false
        };
      }
      
      return decoded;
    } catch (error: any) {
      console.error('❌ Erreur décodage token (JwtHelper):', error.message);
      return null;
    }
  }

  // === NOUVELLES MÉTHODES POUR GÉRER LE PROBLÈME ===
  
  /**
   * Méthode pour extraire l'ID utilisateur depuis la réponse de login
   * Votre réponse contient: id (UUID), fullName, username, filiale, roles
   */
  extractUserFromLoginResponse(response: any): User {
    console.log('🔍 Extraction utilisateur depuis réponse:', response);
    
    // Votre réponse a cette structure:
    // {
    //   "accessToken": "...",
    //   "id": "6582309c-5bfd-471a-a058-a08ac6a2a8dc", // UUID
    //   "fullName": "administrator",
    //   "username": "admin",
    //   "filiale": "ALL",
    //   "roles": ["ROLE_ADMIN"],
    //   ...
    // }
    
    return {
      id: 0, // ID numérique manquant, sera récupéré via API
      publicId: response.id || '', // UUID
      nom: response.fullName || '',
      username: response.username || '',
      email: '', // Non fourni dans la réponse
      roles: response.roles && response.roles.length > 0 
        ? response.roles[0].replace('ROLE_', '') 
        : 'USER',
      enable: true,
      filiale: response.filiale || '',
      observation: '',
      createdAt: new Date(),
      lastModifiedAt: new Date(),
      accessToken: response.accessToken || response.token
    };
  }

  // === INFORMATIONS UTILISATEUR DEPUIS TOKEN ===
  
  getUserIdFromToken(): number {
    const decoded = this.decodeToken();
    if (!decoded) return 0;
    
    // Votre token ne contient probablement pas l'ID numérique
    return decoded.userId || 0;
  }

  getPublicIdFromToken(): string {
    const decoded = this.decodeToken();
    if (!decoded) return '';
    
    return decoded.id || ''; // L'UUID est dans le champ 'id'
  }

  getUsernameFromToken(): string {
    const decoded = this.decodeToken();
    if (!decoded) return '';
    
    return decoded.username || decoded.sub || '';
  }

  getFullNameFromToken(): string {
    const decoded = this.decodeToken();
    if (!decoded) return '';
    
    return decoded.fullName || '';
  }

  getRolesFromToken(): string[] {
    const decoded = this.decodeToken();
    if (!decoded) return [];
    
    const roles = decoded.roles || [];
    
    if (Array.isArray(roles)) {
      return roles;
    } else if (typeof roles === 'string') {
      return [roles];
    }
    
    return [];
  }

  // === MÉTHODES UTILES ===
  
  getTokenExpiration(): Date | null {
    const token = this.getToken();
    
    if (!token) {
      return null;
    }
    
    try {
      return this.jwtHelper.getTokenExpirationDate(token);
    } catch (error) {
      console.error('❌ Erreur récupération expiration:', error);
      
      const decoded = this.decodeToken();
      if (decoded?.exp) {
        return new Date(decoded.exp * 1000);
      }
      
      return null;
    }
  }

  getTokenExpirationInMinutes(): number {
    const expiration = this.getTokenExpiration();
    
    if (!expiration) {
      return 0;
    }
    
    const now = new Date();
    const diffMs = expiration.getTime() - now.getTime();
    const minutes = Math.round(diffMs / (1000 * 60));
    
    return minutes > 0 ? minutes : 0;
  }

  // === VALIDATION ===
  
  hasValidToken(): boolean {
    const token = this.getToken();
    
    if (!token) {
      return false;
    }
    
    return !this.isTokenExpired();
  }

  validateToken(): { valid: boolean; reason?: string; payload?: any } {
    const token = this.getToken();
    if (!token) {
      return { valid: false, reason: 'Aucun token disponible' };
    }
    
    if (!this.isValidJWTFormat(token)) {
      return { valid: false, reason: 'Format JWT invalide' };
    }
    
    try {
      const isExpired = this.jwtHelper.isTokenExpired(token);
      if (isExpired) {
        return { valid: false, reason: 'Token expiré' };
      }
      
      const decoded = this.decodeToken();
      if (!decoded || !decoded.sub) {
        return { valid: false, reason: 'Token mal formé' };
      }
      
      return { 
        valid: true, 
        payload: decoded 
      };
      
    } catch (error: any) {
      console.error('❌ Erreur validation token:', error.message);
      return { valid: false, reason: `Erreur technique: ${error.message}` };
    }
  }

  // === DÉBOGUAGE ===
  
  debugTokenInfo(): void {
    console.log('=== DÉBOGUAGE TOKEN ===');
    
    const token = this.getToken();
    const user = this.getUser();
    const validation = this.validateToken();
    
    console.log('1. Token présent:', token ? 'OUI' : 'NON');
    console.log('2. Token valide:', validation.valid, validation.reason || '');
    
    if (token) {
      console.log('   - Longueur:', token.length, 'caractères');
      console.log('   - Format valide:', this.isValidJWTFormat(token));
      console.log('   - Expiré:', this.isTokenExpired());
      
      try {
        const decoded = this.decodeToken();
        if (decoded) {
          console.log('   - Username:', decoded.sub);
          console.log('   - UUID:', decoded.id);
          console.log('   - FullName:', decoded.fullName);
          console.log('   - Rôles:', decoded.roles);
          console.log('   - Expiration:', this.getTokenExpiration()?.toLocaleString());
          console.log('   - Expire dans:', this.getTokenExpirationInMinutes(), 'minutes');
        }
      } catch (e) {
        console.log('   - Erreur décodage');
      }
    }
    
    console.log('3. User dans storage:', user ? 'OUI' : 'NON');
    if (user) {
      console.log('   - User:', {
        id: user.id,
        publicId: user.publicId,
        username: user.username,
        nom: user.nom,
        roles: user.roles
      });
    }
    
    console.log('=== FIN DÉBOGUAGE ===');
  }

  // === VÉRIFICATION ADMIN ===
  
  isAdmin(): boolean {
    try {
      const user = this.getUser();
      if (user) {
        return user.roles === 'ADMIN' || user.roles.includes('ADMIN');
      }
      
      const roles = this.getRolesFromToken();
      return roles.some(role => 
        role === 'ADMIN' || 
        role === 'ROLE_ADMIN' || 
        role.includes('ADMIN')
      );
      
    } catch (error) {
      console.error('❌ Erreur vérification admin:', error);
      return false;
    }
  }

  // === MÉTHODES POUR LE PROBLÈME D'ID ===
  
  /**
   * Récupère l'UUID depuis le token ou l'utilisateur stocké
   */
  getCurrentPublicId(): string {
    const user = this.getUser();
    if (user?.publicId) {
      return user.publicId;
    }
    
    const decoded = this.decodeToken();
    return decoded?.id || '';
  }

  /**
   * Récupère l'ID numérique depuis l'utilisateur stocké
   */
  getCurrentNumericId(): number {
    const user = this.getUser();
    return user?.id || 0;
  }

  /**
   * Met à jour l'ID numérique de l'utilisateur stocké
   */
  updateUserNumericId(numericId: number): void {
    try {
      const user = this.getUser();
      if (user) {
        user.id = numericId;
        this.saveUser(user);
        console.log('✅ ID numérique mis à jour:', numericId);
      }
    } catch (error) {
      console.error('❌ Erreur mise à jour ID numérique:', error);
    }
  }

  // === INITIALISATION ===
  
  initializeFromStorage(): void {
    console.log('🔍 Initialisation depuis storage...');
    this.debugTokenInfo();
    
    const token = this.getToken();
    if (token && !this.isTokenExpired()) {
      console.log('✅ Token valide trouvé');
      
      // Si pas d'utilisateur stocké mais token valide, essayer de reconstruire
      const user = this.getUser();
      if (!user) {
        console.log('⚠️ Utilisateur non trouvé, reconstruction depuis token...');
        this.reconstructUserFromToken();
      }
    } else {
      console.log('❌ Token invalide ou absent');
    }
  }

  private reconstructUserFromToken(): void {
    try {
      const decoded = this.decodeToken();
      if (!decoded) return;
      
      const user: User = {
        id: 0,
        publicId: decoded.id || '',
        nom: decoded.fullName || '',
        username: decoded.sub || '',
        email: '',
        roles: decoded.roles && decoded.roles.length > 0 
          ? decoded.roles[0].replace('ROLE_', '') 
          : 'USER',
        enable: true,
        filiale: decoded.filiale || '',
        observation: '',
        createdAt: new Date(),
        lastModifiedAt: new Date()
      };
      
      this.saveUser(user);
      console.log('✅ Utilisateur reconstruit depuis token');
    } catch (error) {
      console.error('❌ Erreur reconstruction utilisateur:', error);
    }
  }

  // === TEST TOKEN ===
  
  testCurrentToken(): { status: string; details: any } {
    const token = this.getToken();
    
    if (!token) {
      return { status: 'NO_TOKEN', details: {} };
    }
    
    const isValidFormat = this.isValidJWTFormat(token);
    const isExpired = this.isTokenExpired();
    const decoded = this.decodeToken();
    
    return {
      status: isValidFormat ? (isExpired ? 'EXPIRED' : 'VALID') : 'INVALID_FORMAT',
      details: {
        length: token.length,
        payload: decoded
      }
    };
  }
}