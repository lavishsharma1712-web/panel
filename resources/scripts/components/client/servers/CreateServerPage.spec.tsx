/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateServerPage from './CreateServerPage';

const mocks = vi.hoisted(() => ({
    mutateAsync: vi.fn(),
    attributes: {
        enabled: true,
        max_servers: 2,
        owned_servers: 0,
        can_create: true,
        resources: { memory: 1024, disk: 2048, cpu: 100 },
        eggs: [
            {
                uuid: 'egg-one',
                name: 'Minecraft',
                description: 'A Minecraft server',
                available: true,
                variables: [
                    {
                        name: 'Server port',
                        description: 'The port players connect to',
                        env_variable: 'SERVER_PORT',
                        default_value: '25565',
                        is_editable: true,
                        required: true,
                        rules: 'required|integer',
                    },
                    {
                        name: 'Administrator value',
                        description: null,
                        env_variable: 'ADMIN_VALUE',
                        default_value: 'server-controlled',
                        is_editable: false,
                        required: false,
                        rules: null,
                    },
                ],
            },
        ],
    },
}));

vi.mock('@tanstack/react-router', () => ({
    Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => <a href={to} {...props} />,
}));
vi.mock('@/api/client/deployments', () => ({
    useDeploymentOptions: () => ({
        data: { attributes: mocks.attributes },
        isLoading: false,
        error: null,
        refetch: vi.fn(),
    }),
    useCreateClientServer: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));
vi.mock('@/components/elements/PageContentBlock', () => ({
    default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/elements/PageHeading', () => ({
    default: ({ title, description }: { title: string; description?: string }) => (
        <header>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
        </header>
    ),
}));
vi.mock('@/components/elements/Card', () => ({
    default: ({ title, children }: { title: string; children: ReactNode }) => (
        <section>
            <h2>{title}</h2>
            {children}
        </section>
    ),
}));

beforeEach(() => {
    mocks.attributes.enabled = true;
    mocks.attributes.can_create = true;
    mocks.attributes.owned_servers = 0;
    mocks.attributes.eggs[0].available = true;
    mocks.attributes.eggs[0].variables[0].default_value = '25565';
    mocks.mutateAsync.mockReset();
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('CreateServerPage', () => {
    it('submits only editable egg variables and the selected egg', async () => {
        mocks.mutateAsync.mockReturnValue(new Promise(() => {}));
        render(<CreateServerPage />);

        fireEvent.change(screen.getByLabelText('Server name'), { target: { value: 'My world' } });
        fireEvent.change(screen.getByLabelText(/Server port/), { target: { value: '25566' } });
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create server' }));
        });

        expect(mocks.mutateAsync).toHaveBeenCalledWith({
            name: 'My world',
            egg_uuid: 'egg-one',
            environment: { SERVER_PORT: '25566' },
        });
    });

    it('explains when client deployment is disabled instead of showing a creation form', () => {
        mocks.attributes.enabled = false;
        mocks.attributes.can_create = false;
        render(<CreateServerPage />);

        expect(screen.getByText('Client server creation is disabled')).toBeVisible();
        expect(screen.getByText('An administrator has disabled normal-user server creation.')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Create server' })).not.toBeInTheDocument();
    });

    it('requires an editable value before calling the deployment API', async () => {
        mocks.attributes.eggs[0].variables[0].default_value = '';
        render(<CreateServerPage />);
        fireEvent.change(screen.getByLabelText('Server name'), { target: { value: 'My world' } });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create server' }));
        });

        expect(screen.getByRole('alert')).toHaveTextContent('Server port is required.');
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
    });
});
