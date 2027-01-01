import { describe, expect, it } from 'vitest';
import { detect } from '../src/detect.js';
import { allFixtures } from './fixtures.js';
import { SUPPORT_MATRIX, supportFor } from '../src/support-matrix.js';

describe('support matrix (EPRO-02)', () => {
  it('chaque entrée de la matrice a une fixture correspondante', () => {
    const fixtureNames = new Set(allFixtures().map((f) => f.name));
    for (const entry of SUPPORT_MATRIX) {
      expect(fixtureNames.has(entry.fixture), `fixture manquante : ${entry.fixture} (framework ${entry.framework})`).toBe(true);
    }
  });

  it('chaque entrée de la matrice se détecte avec le bon framework et déployabilité', () => {
    const byName = new Map(allFixtures().map((f) => [f.name, f.snapshot]));
    for (const entry of SUPPORT_MATRIX) {
      const snapshot = byName.get(entry.fixture);
      expect(snapshot, `fixture introuvable : ${entry.fixture}`).toBeDefined();

      const result = detect(snapshot!);
      expect(result.framework, `${entry.fixture}: framework détecté`).toBe(entry.framework);
      expect(result.plan, `${entry.fixture}: plan produit`).toBeDefined();
      expect(result.plan?.deployability, `${entry.fixture}: déployabilité`).toBe(
        entry.expectedDeployability,
      );
    }
  });

  it('chaque framework détecté par le détecteur a une entrée dans la matrice', () => {
    const matrixFrameworks = new Set(SUPPORT_MATRIX.map((e) => e.framework));

    // Détecte chaque fixture et collecte les frameworks produits.
    const detectedFrameworks = new Set<import('../src/types.js').Framework>();
    for (const fixture of allFixtures()) {
      const result = detect(fixture.snapshot);
      if (result.framework) detectedFrameworks.add(result.framework);
    }

    for (const fw of detectedFrameworks) {
      expect(matrixFrameworks.has(fw), `framework détecté sans entrée de matrice : ${fw}`).toBe(true);
    }
  });

  it('supportFor retourne undefined pour un framework inconnu', () => {
    expect(supportFor('ruby' as import('../src/types.js').Framework)).toBeUndefined();
  });

  it('certifiedFrameworks ne retourne que des statuts certified', () => {
    for (const fw of SUPPORT_MATRIX.filter((e) => e.status === 'certified').map((e) => e.framework)) {
      expect(supportFor(fw)?.status).toBe('certified');
    }
  });

  it('la matrice contient au moins une entrée par catégorie de déployabilité', () => {
    const deployabilities = new Set(SUPPORT_MATRIX.map((e) => e.expectedDeployability));
    expect(deployabilities.has('single-service-generated')).toBe(true);
    expect(deployabilities.has('compose-provided')).toBe(true);
    expect(deployabilities.has('dockerfile-provided')).toBe(true);
  });
});
