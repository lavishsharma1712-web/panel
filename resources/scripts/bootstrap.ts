import type { UserData } from '@/api/account/types';
import type { SiteSettings } from '@/api/settings/types';
import type { DevelopmentPayload } from '@/extensions/development';
import type { SiteExtensionEntry } from '@/extensions/registry';
import { isObject, isString } from '@/lib/objects';

export type ThemeScheme = 'dark' | 'light';
export type ThemeSettingValue = string | number | boolean | null;

/** The active theme as the server renders it; `classic` with an empty chain when none is active. */
export interface ThemeBootstrap {
    id: string;
    /** Parent first, excluding classic; `development` is set while `p:extension:dev` serves an entry. */
    chain: {
        id: string;
        version: string;
        entry: string | null;
        development?: DevelopmentPayload | null;
    }[];
    settings: Record<string, ThemeSettingValue>;
    scheme: ThemeScheme;
    schemes: ThemeScheme[];
    safeMode: boolean;
    preview: boolean;
}

interface ExtendedWindow extends Window {
    SiteConfiguration?: SiteSettings & {
        extensions?: SiteExtensionEntry[];
        theme?: Partial<ThemeBootstrap>;
    };
    PterodactylUser?: {
        uuid: string;
        username: string;
        email: string;
        root_admin: boolean;
        use_totp: boolean;
        language: string;
        avatar?: string | null;
        updated_at: string;
        created_at: string;
    };
}

type BootstrapUser = NonNullable<ExtendedWindow['PterodactylUser']>;

const hasBootstrapIdentity = <T>(value: T): boolean =>
    isObject(value) &&
    'uuid' in value &&
    isString(value.uuid) &&
    value.uuid.length > 0 &&
    'username' in value &&
    isString(value.username) &&
    'email' in value &&
    isString(value.email);

const hasBootstrapMetadata = <T>(value: T): boolean =>
    isObject(value) &&
    'language' in value &&
    isString(value.language) &&
    'created_at' in value &&
    isString(value.created_at) &&
    'updated_at' in value &&
    isString(value.updated_at);

const hasBootstrapFlags = <T>(value: T): boolean =>
    isObject(value) &&
    'root_admin' in value &&
    (value.root_admin === true || value.root_admin === false) &&
    'use_totp' in value &&
    (value.use_totp === true || value.use_totp === false);

const isBootstrapUser = <T>(value: T): value is T & BootstrapUser =>
    hasBootstrapIdentity(value) && hasBootstrapMetadata(value) && hasBootstrapFlags(value);

export const getBootstrapUser = (): UserData | undefined => {
    const user = (window as ExtendedWindow).PterodactylUser;

    return user
        ? {
              uuid: user.uuid,
              username: user.username,
              email: user.email,
              language: user.language,
              avatar: user.avatar ?? null,
              rootAdmin: user.root_admin,
              useTotp: user.use_totp,
              createdAt: new Date(user.created_at),
              updatedAt: new Date(user.updated_at),
          }
        : undefined;
};

let sessionEnded = false;

export const endBootstrapSession = (): void => {
    sessionEnded = true;
};

export const hasBootstrapSession = (): boolean => !sessionEnded && !!getBootstrapUser()?.uuid;

/**
 * Blade normally supplies `PterodactylUser` in the document. A development SPA
 * does not, so recover the same payload from the session before the router runs.
 * Guests and unavailable backends simply remain on the guest route.
 */
export const hydrateBootstrapSession = async (): Promise<void> => {
    if (getBootstrapUser()) {
        return;
    }

    try {
        const response = await fetch('/auth/bootstrap', {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
            return;
        }

        const payload: unknown = await response.json();
        const user = isObject(payload) && 'data' in payload ? payload.data : undefined;

        if (isBootstrapUser(user)) {
            (window as ExtendedWindow).PterodactylUser = user;
        }
    } catch {
        // The regular guest route can still render when this optional request fails.
    }
};

export const getBootstrapSiteSettings = (): SiteSettings | undefined => (window as ExtendedWindow).SiteConfiguration;

export const getBootstrapExtensions = (): SiteExtensionEntry[] =>
    (window as ExtendedWindow).SiteConfiguration?.extensions ?? [];

const classicTheme: ThemeBootstrap = {
    id: 'classic',
    chain: [],
    settings: {},
    scheme: 'dark',
    schemes: ['dark'],
    safeMode: false,
    preview: false,
};

export const getBootstrapTheme = (): ThemeBootstrap => ({
    ...classicTheme,
    ...(window as ExtendedWindow).SiteConfiguration?.theme,
});

export type ThemeChainEntry = ThemeBootstrap['chain'][number];

export const getBootstrapThemeChain = (): ThemeChainEntry[] => getBootstrapTheme().chain;
