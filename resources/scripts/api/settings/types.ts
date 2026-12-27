export interface SiteSettings {
    name: string;
    /** Where the logo uploaded in the admin settings is served from, if there is one. */
    logo: string | null;
    locale: string;
    userAvatarsEnabled: boolean;
    /** Public registration and client deployment switches supplied by the panel. */
    registrationEnabled?: boolean;
    clientServersEnabled?: boolean;
    recaptcha: {
        enabled: boolean;
        siteKey: string;
    };
}
