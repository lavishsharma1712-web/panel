/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type BootstrapWindow = Window & { PterodactylUser?: object };

const bootstrap = window as BootstrapWindow;
const user = {
    uuid: 'user-uuid',
    username: 'alex',
    email: 'alex@example.test',
    root_admin: true,
    use_totp: false,
    language: 'en',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
    vi.resetModules();
    delete bootstrap.PterodactylUser;
});

afterEach(() => {
    vi.unstubAllGlobals();
    delete bootstrap.PterodactylUser;
});

it('hydrates a missing Blade user from the session before routing', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: user }) });

    vi.stubGlobal('fetch', fetcher);
    const { getBootstrapUser, hasBootstrapSession, hydrateBootstrapSession } = await import('@/bootstrap');

    await hydrateBootstrapSession();

    expect(fetcher).toHaveBeenCalledWith(
        '/auth/bootstrap',
        expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' })
    );
    expect(hasBootstrapSession()).toBe(true);
    expect(getBootstrapUser()).toMatchObject({ uuid: user.uuid, rootAdmin: true, useTotp: false });
});

it('does not replace a user already supplied by Blade', async () => {
    bootstrap.PterodactylUser = user;
    const fetcher = vi.fn();

    vi.stubGlobal('fetch', fetcher);
    const { hydrateBootstrapSession } = await import('@/bootstrap');

    await hydrateBootstrapSession();

    expect(fetcher).not.toHaveBeenCalled();
    expect(bootstrap.PterodactylUser).toBe(user);
});

it('leaves the router in guest mode when there is no session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: null }) }));
    const { hasBootstrapSession, hydrateBootstrapSession } = await import('@/bootstrap');

    await hydrateBootstrapSession();

    expect(hasBootstrapSession()).toBe(false);
});
