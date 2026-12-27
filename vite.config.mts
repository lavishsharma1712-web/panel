import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath, URL } from 'node:url';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { classicSdkImports } from './scripts/classic-sdk-imports.mjs';

// A single build hash exposed to the app the same way the old webpack EnvironmentPlugin did.
const buildHash = process.env.PTERODACTYL_BUILD_HASH ?? Date.now().toString(16);

type ViteManifestEntry = {
    file: string;
    integrity: string;
    css?: string[];
    cssIntegrity?: Record<string, string>;
};

function integrityFor(outDir: string, fileName: string) {
    const contents = readFileSync(join(outDir, fileName));

    return 'sha384-' + createHash('sha384').update(contents).digest('base64');
}

/**
 * Blade serves locale JSON from Laravel. A Vite-only preview has no PHP translation loader,
 * so answer that one development request with an empty, valid namespace instead of the SPA's
 * HTML fallback. API requests are deliberately not mocked: they still require the real panel.
 */
function developmentPreview(): Plugin {
    return {
        name: 'pterodactyl-development-preview',
        apply: 'serve',
        configureServer(server) {
            const publicLocale = fileURLToPath(new URL('./public/locales/locale.json', import.meta.url));

            server.middlewares.use((request, response, next) => {
                const pathname = (request.url ?? '').split('?', 1)[0];

                if (request.method !== 'GET' || pathname !== '/locales/locale.json' || existsSync(publicLocale)) {
                    next();
                    return;
                }

                const query = new URLSearchParams((request.url ?? '').split('?', 2)[1] ?? '');
                const locale = query.get('locale') ?? 'en';
                const namespace = query.get('namespace') ?? 'translation';

                response.statusCode = 200;
                response.setHeader('Content-Type', 'application/json');
                response.setHeader('Cache-Control', 'no-store');
                response.end(JSON.stringify({ [locale]: { [namespace]: {} } }));
            });
        },
    };
}

/** Add SRI data to Vite's native manifest without changing its shape or keys. */
function manifestIntegrity() {
    return {
        name: 'pterodactyl-manifest-integrity',
        apply: 'build' as const,
        enforce: 'post' as const,
        writeBundle(options: { dir?: string }) {
            const outDir = options.dir!;
            const manifestPath = join(outDir, 'manifest.json');
            const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ViteManifestEntry>;

            for (const entry of Object.values(manifest)) {
                entry.integrity = integrityFor(outDir, entry.file);
                if (entry.css?.length) {
                    entry.cssIntegrity = Object.fromEntries(
                        entry.css.map((fileName) => [fileName, integrityFor(outDir, fileName)])
                    );
                }
            }

            writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
        },
    };
}

/**
 * The chunks the main entry imports statically. They are loaded before any lazy import runs, so the
 * preload list of a lazy import leaves them out.
 */
function mainEntryChunks(entry: string) {
    const chunks = new Set<string>();
    const plugin: Plugin = {
        name: 'pterodactyl-main-entry-chunks',
        apply: 'build',
        generateBundle(_options, bundle) {
            const visit = (fileName: string) => {
                const chunk = bundle[fileName];

                if (chunks.has(fileName) || chunk?.type !== 'chunk') {
                    return;
                }

                chunks.add(fileName);
                chunk.imports.forEach(visit);
            };
            const main = Object.values(bundle).find(
                (output) => output.type === 'chunk' && output.facadeModuleId === entry
            );

            chunks.clear();
            if (main) {
                visit(main.fileName);
            }
        },
    };

    return { plugin, resolveDependencies: (_file: string, deps: string[]) => deps.filter((dep) => !chunks.has(dep)) };
}

export default defineConfig(({ mode }) => {
    const isProduction = mode === 'production';
    const mainChunks = mainEntryChunks(fileURLToPath(new URL('./resources/scripts/index.tsx', import.meta.url)));

    return {
        // Blade owns the production document and asset URLs. The development HTML entry
        // needs Vite's normal root base so its module and stylesheet URLs resolve.
        base: isProduction ? '/assets/' : '/',
        // Laravel already serves public/ directly; copying it into public/assets
        // would recurse because the build output itself lives under public/. The
        // development server can serve those same public assets directly.
        publicDir: isProduction ? false : 'public',
        define: {
            // process.env.NODE_ENV is still consumed by bundled third-party libs (React et al.).
            'process.env.NODE_ENV': JSON.stringify(isProduction ? 'production' : 'development'),
            // App code reads the build hash via import.meta.env (see resources/scripts/vite-env.d.ts);
            // debug toggling uses Vite's built-in import.meta.env.DEV.
            'import.meta.env.WEBPACK_BUILD_HASH': JSON.stringify(buildHash),
        },
        resolve: {
            alias: {
                '@': fileURLToPath(new URL('./resources/scripts', import.meta.url)),
                '@feature': fileURLToPath(new URL('./resources/scripts/components/server/features', import.meta.url)),
            },
        },
        plugins: [
            developmentPreview(),
            // SWC-based React plugin (Fast Refresh + automatic JSX runtime) — replaces the
            // Babel-based @vitejs/plugin-react, removing Babel from the toolchain entirely.
            // No custom transforms are needed (twin.macro / styled-components are long gone).
            react(),
            manifestIntegrity(),
            mainChunks.plugin,
            classicSdkImports(fileURLToPath(new URL('./resources/scripts/', import.meta.url))),
        ],
        build: {
            outDir: 'public/assets',
            manifest: 'manifest.json',
            modulePreload: { resolveDependencies: mainChunks.resolveDependencies },
            // Don't wipe the directory — it holds tracked legacy webpack output + fonts/images.
            // Hashed filenames prevent collisions; stale files can be pruned separately.
            emptyOutDir: false,
            assetsDir: '',
            sourcemap: !isProduction,
            chunkSizeWarningLimit: 2000,
            rollupOptions: {
                input: {
                    main: fileURLToPath(new URL('./resources/scripts/index.tsx', import.meta.url)),
                    // The panel stylesheet is linked by Blade, before a theme's.
                    stylesheet: fileURLToPath(new URL('./resources/scripts/assets/tailwind.css', import.meta.url)),
                    // Shared extension-runtime entries: each is emitted as a real module
                    // chunk whose exports ARE the package's exports, at a URL recorded in
                    // manifest.json. The import map maps bare specifiers ("react", ...)
                    // to these URLs, so runtime-loaded extension bundles share the exact
                    // module instances the panel itself uses — one React, one QueryClient.
                    // Each entry goes through a tiny wrapper module (see ext-runtime/*.ts):
                    // React et al. are CommonJS, and a direct package entry would emit a
                    // default-only facade — the wrappers force full named-export synthesis.
                    react: fileURLToPath(new URL('./resources/scripts/ext-runtime/react.ts', import.meta.url)),
                    'react-jsx-runtime': fileURLToPath(
                        new URL('./resources/scripts/ext-runtime/react-jsx-runtime.ts', import.meta.url)
                    ),
                    'react-dom': fileURLToPath(
                        new URL('./resources/scripts/ext-runtime/react-dom.ts', import.meta.url)
                    ),
                    'react-dom-client': fileURLToPath(
                        new URL('./resources/scripts/ext-runtime/react-dom-client.ts', import.meta.url)
                    ),
                    'tanstack-react-query': fileURLToPath(
                        new URL('./resources/scripts/ext-runtime/tanstack-react-query.ts', import.meta.url)
                    ),
                    sdk: fileURLToPath(new URL('./resources/scripts/sdk/index.ts', import.meta.url)),
                    'sdk-api': fileURLToPath(new URL('./resources/scripts/sdk/api.ts', import.meta.url)),
                    'sdk-theme': fileURLToPath(new URL('./resources/scripts/sdk/theme.ts', import.meta.url)),
                },
                // Keep every entry's export signature intact — the runtime entries are
                // consumed as libraries by extension bundles via the import map.
                preserveEntrySignatures: 'strict' as const,
                output: {
                    entryFileNames: (chunk: { name: string }) =>
                        chunk.name === 'main' ? 'bundle.[hash].js' : 'ext-runtime.[name].[hash].js',
                    chunkFileNames: '[name].[hash].js',
                    assetFileNames: '[name].[hash][extname]',
                },
            },
        },
        server: {
            host: true,
            port: 5173,
            strictPort: false,
            // Arena previews are served from a per-session e2b.app hostname.
            allowedHosts: ['.e2b.app'],
            // Keep browser requests relative while the development server talks to Laravel.
            // GET auth pages stay on Vite so client-side routing continues to work; their POST
            // endpoints and all API/session endpoints are handled by the real panel.
            proxy: {
                '/api': {
                    target: process.env.PANEL_DEV_BACKEND_URL ?? 'http://127.0.0.1:8000',
                    changeOrigin: true,
                },
                '/sanctum': {
                    target: process.env.PANEL_DEV_BACKEND_URL ?? 'http://127.0.0.1:8000',
                    changeOrigin: true,
                },
                '/auth': {
                    target: process.env.PANEL_DEV_BACKEND_URL ?? 'http://127.0.0.1:8000',
                    changeOrigin: true,
                    bypass: (request) => {
                        const pathname = (request.url ?? '').split('?', 1)[0];

                        // Auth pages remain Vite routes, except for the JSON session
                        // bootstrap used when Blade did not render the document.
                        return request.method === 'GET' && pathname !== '/auth/bootstrap' ? request.url : undefined;
                    },
                },
            },
        },
    };
});
