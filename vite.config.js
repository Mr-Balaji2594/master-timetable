import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.scss', 'resources/js/app.jsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
    ],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'resources/js'),
        },
    },
    server: {
        host: '127.0.0.1',
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes('node_modules')) return;
                    if (id.includes('@react-pdf')) return 'pdf';
                    if (id.includes('@tanstack')) return 'table';
                    if (id.includes('react-hook-form') || id.includes('@hookform') || id.includes('/zod/')) return 'forms';
                    if (id.includes('react-bootstrap') || id.includes('react-select')) return 'ui';
                    if (id.includes('@inertiajs')) return 'react';
                    if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'react';
                },
            },
        },
    },
});
