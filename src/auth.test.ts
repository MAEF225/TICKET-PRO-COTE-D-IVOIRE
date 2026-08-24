import { describe, it, expect } from 'vitest';
import { UserRole } from './types';
import { createSafeStorage } from './services/supabase';
import { mockEvents, mockOrganizer, mockTickets } from './data/mockData';

// Role normalization logic tested
const normalizeRole = (role?: string | null): UserRole => {
  if (!role) return 'organizer';
  const clean = role.toLowerCase().trim();
  if (clean === 'scanner_agent' || clean === 'agent' || clean === 'scanner' || clean === 'controleur') {
    return 'scanner_agent';
  }
  if (clean === 'admin' || clean === 'superadmin') {
    return 'admin';
  }
  return 'organizer';
};

describe('Auth Role Normalization & Route Target Validation', () => {
  it('should normalize organizer variations', () => {
    expect(normalizeRole('organizer')).toBe('organizer');
    expect(normalizeRole('ORGANISATEUR')).toBe('organizer');
    expect(normalizeRole('Organizer')).toBe('organizer');
    expect(normalizeRole('')).toBe('organizer');
    expect(normalizeRole(null)).toBe('organizer');
  });

  it('should normalize scanner agent variations', () => {
    expect(normalizeRole('scanner_agent')).toBe('scanner_agent');
    expect(normalizeRole('AGENT')).toBe('scanner_agent');
    expect(normalizeRole('scanner')).toBe('scanner_agent');
    expect(normalizeRole('controleur')).toBe('scanner_agent');
  });

  it('should normalize admin variations', () => {
    expect(normalizeRole('admin')).toBe('admin');
    expect(normalizeRole('ADMIN')).toBe('admin');
    expect(normalizeRole('superadmin')).toBe('admin');
  });

  it('should resolve correct target tab based on role', () => {
    const getTargetTab = (role: UserRole) => (role === 'scanner_agent' ? 'scanner' : 'dashboard');
    expect(getTargetTab('organizer')).toBe('dashboard');
    expect(getTargetTab('admin')).toBe('dashboard');
    expect(getTargetTab('scanner_agent')).toBe('scanner');
  });

  it('should provide resilient fallback storage for Safari Private Browsing', () => {
    const storage = createSafeStorage();
    storage.setItem('test_key', 'test_value');
    expect(storage.getItem('test_key')).toBe('test_value');
    storage.removeItem('test_key');
    expect(storage.getItem('test_key')).toBeNull();
  });

  it('should validate demo organizer and test tickets integrity', () => {
    expect(mockOrganizer.email).toBe('organisateur.test@tkpro.ci');
    expect(mockEvents.length).toBeGreaterThan(0);
    expect(mockEvents[0].title).toContain('[TEST]');
    expect(mockTickets.length).toBeGreaterThan(0);
    expect(mockTickets[0].qrCodeValue).toBeTruthy();
  });
});


