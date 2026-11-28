/** @type {import('@commitlint/types').UserConfig} */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Scopes used in this repo. Keeping the list closed means a typo gets
    // caught rather than quietly creating a new scope nobody greps for.
    'scope-enum': [
      2,
      'always',
      [
        'auth',
        'kyc',
        'marketplace',
        'dashboard',
        'properties',
        'tenants',
        'leases',
        'rent',
        'maintenance',
        'portal',
        'seller',
        'db',
        'seed',
        'ui',
        'deps',
      ],
    ],
    'body-max-line-length': [1, 'always', 100],
  },
}
