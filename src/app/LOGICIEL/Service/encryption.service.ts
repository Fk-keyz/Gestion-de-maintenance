// services/encryption.service.ts
import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';

@Injectable({
  providedIn: 'root'
})
export class EncryptionService {
  // Clé secrète - À CHANGER pour votre environnement
  // Idéalement, cette clé devrait être récupérée depuis une API sécurisée
  private readonly SECRET_KEY = 'votre-clé-secrete-tres-longue-et-complexe-pour-2024!';

  constructor() {
    console.log('🔐 Service de chiffrement initialisé');
  }

  /**
   * Chiffre une chaîne de caractères avec AES
   * @param data - Données à chiffrer
   * @returns Données chiffrées en chaîne base64
   */
  encrypt(data: string): string {
    try {
      if (!data) {
        throw new Error('Aucune donnée à chiffrer');
      }

      const encrypted = CryptoJS.AES.encrypt(data, this.SECRET_KEY).toString();
      return encrypted;
    } catch (error) {
      console.error('❌ Erreur lors du chiffrement:', error);
      throw new Error('Échec du chiffrement des données');
    }
  }

  /**
   * Déchiffre une chaîne de caractères chiffrée avec AES
   * @param encryptedData - Données chiffrées
   * @returns Données déchiffrées ou null si erreur
   */
  decrypt(encryptedData: string): string | null {
    try {
      if (!encryptedData) {
        throw new Error('Aucune donnée à déchiffrer');
      }

      const bytes = CryptoJS.AES.decrypt(encryptedData, this.SECRET_KEY);
      const decrypted = bytes.toString(CryptoJS.enc.Utf8);
      
      if (!decrypted) {
        throw new Error('Résultat du déchiffrement vide');
      }

      return decrypted;
    } catch (error) {
      console.error('❌ Erreur lors du déchiffrement:', error);
      return null;
    }
  }

  /**
   * Version avec IV pour plus de sécurité
   */
  encryptWithIV(data: string): string {
    try {
      const iv = CryptoJS.lib.WordArray.random(16);
      const encrypted = CryptoJS.AES.encrypt(data, this.SECRET_KEY, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      });
      
      // Stocker l'IV avec les données chiffrées
      return iv.toString() + ':' + encrypted.toString();
    } catch (error) {
      console.error('❌ Erreur lors du chiffrement avec IV:', error);
      throw new Error('Échec du chiffrement des données');
    }
  }

  decryptWithIV(encryptedData: string): string | null {
    try {
      const [iv, encrypted] = encryptedData.split(':');
      
      if (!iv || !encrypted) {
        throw new Error('Format de données chiffrées invalide');
      }

      const decrypted = CryptoJS.AES.decrypt(encrypted, this.SECRET_KEY, {
        iv: CryptoJS.enc.Hex.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      });
      
      return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (error) {
      console.error('❌ Erreur lors du déchiffrement avec IV:', error);
      return null;
    }
  }

  /**
   * Génère un hash SHA-256 d'une chaîne
   */
  hash(data: string): string {
    return CryptoJS.SHA256(data).toString();
  }

  /**
   * Vérifie si une chaîne est déjà chiffrée (approximatif)
   */
  isEncrypted(data: string): boolean {
    // Vérifie si la chaîne ressemble à du texte chiffré AES
    try {
      // Le texte chiffré AES est généralement en base64 et plus long
      const base64Regex = /^[A-Za-z0-9+/=]+$/;
      return data.length > 50 && base64Regex.test(data);
    } catch {
      return false;
    }
  }
}