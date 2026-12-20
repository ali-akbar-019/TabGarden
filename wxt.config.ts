import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'TabGarden',
    description: 'A little space for every task. Save, organize and restore browser tabs as workspaces.',
    permissions: ['tabs', 'storage'],
    optional_permissions: ['tabGroups'],
    browser_specific_settings: {
      gecko: { id: 'tabgarden@ali-akbar-019.github.io' },
    },
  },
});
