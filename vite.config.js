import { defineConfig } from 'vite';
import symfony from 'vite-plugin-symfony';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    plugins: [symfony(), tailwindcss()],
    build: {
        rollupOptions: {
            input: { app: './assets/app.js', project: './assets/project.js' },
        },
    },
});
