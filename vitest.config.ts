import { defineConfig } from 'vitest/config';

// Les calculs seulement : pas de navigateur, pas de PWA. L'heure de Paris est
// fixée pour que les nuits à cheval sur minuit se testent partout pareil.
process.env.TZ = 'Europe/Paris';

export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
