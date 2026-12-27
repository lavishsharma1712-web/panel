import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/components/App';
import { hydrateBootstrapSession } from '@/bootstrap';
import { queryClient } from '@/api/queryClient';
import { syncThemeColorMeta } from '@/lib/theme';
import { bootTheme } from '@/views/boot';
import '@/router/view-transitions.css';
import { followCurrentUserLanguage } from './i18n';

followCurrentUserLanguage(queryClient);
syncThemeColorMeta();

const container = document.getElementById('app');

if (container) {
    const root = createRoot(container);

    // Not a top-level await: one in the entry turns off the bundler's chunk merging for the whole build.
    // Hydrate a missing Blade user first so the authenticated route guard sees the session.
    void hydrateBootstrapSession()
        .then(() => bootTheme())
        .then(() =>
            root.render(
                <React.StrictMode>
                    <App />
                </React.StrictMode>
            )
        );
}
