/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RegisterPage from './RegisterPage';

const mocks = vi.hoisted(() => ({
    mutateAsync: vi.fn(),
    token: vi.fn<() => Promise<string | null>>(),
    openCheckpoint: vi.fn(),
    registrationEnabled: true,
}));

vi.mock('@tanstack/react-router', () => ({
    Link: ({ to, ...props }: ComponentProps<'a'> & { to: string }) => <a href={to} {...props} />,
}));
vi.mock('@/api/auth/queries', () => ({
    useRegister: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));
vi.mock('@/api/settings/queries', () => ({
    useSiteSettings: () => ({ registrationEnabled: mocks.registrationEnabled }),
}));
vi.mock('@/views/auth/captcha', () => ({
    useCaptcha: () => ({ Captcha: null, token: mocks.token }),
}));
vi.mock('@/sdk/navigation', () => ({
    useOpenLoginCheckpoint: () => mocks.openCheckpoint,
}));
vi.mock('@/themes/classic/views/auth/AuthCard', () => ({
    authLinkClass: 'auth-link',
    default: ({ title, submit, children }: { title: string; submit: () => void; children: ReactNode }) => (
        <form
            noValidate
            onSubmit={(event) => {
                event.preventDefault();
                submit();
            }}
        >
            <h2>{title}</h2>
            {children}
        </form>
    ),
}));

beforeEach(() => {
    mocks.registrationEnabled = true;
    mocks.token.mockResolvedValue('');
    mocks.mutateAsync.mockReset();
    mocks.openCheckpoint.mockReset();
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function fillValidForm() {
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: ' player ' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: ' player@example.test ' } });
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: ' Alex ' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: ' Player ' } });
    fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'correct-horse' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'correct-horse' } });
}

describe('RegisterPage', () => {
    it('submits an allow-listed registration payload and hands off a checkpoint', async () => {
        mocks.token.mockResolvedValue('captcha-token');
        mocks.mutateAsync.mockResolvedValue({ data: { complete: false, confirmation_token: 'checkpoint-token' } });
        render(<RegisterPage />);
        fillValidForm();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
        });

        expect(mocks.mutateAsync).toHaveBeenCalledWith({
            body: {
                email: 'player@example.test',
                username: 'player',
                name_first: 'Alex',
                name_last: 'Player',
                password: 'correct-horse',
                password_confirmation: 'correct-horse',
                'g-recaptcha-response': 'captcha-token',
            },
        });
        await waitFor(() => expect(mocks.openCheckpoint).toHaveBeenCalledWith('checkpoint-token'));
    });

    it('validates required fields and password confirmation before requesting a captcha', async () => {
        render(<RegisterPage />);
        fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'correct-horse' } });
        fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different-password' } });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
        });

        expect(screen.getByText('A username is required.')).toBeVisible();
        expect(screen.getByText('Passwords do not match.')).toBeVisible();
        expect(mocks.token).not.toHaveBeenCalled();
        expect(mocks.mutateAsync).not.toHaveBeenCalled();
    });

    it('disables the form when public registration is disabled', () => {
        mocks.registrationEnabled = false;
        render(<RegisterPage />);

        expect(
            screen.getByText('Public registration is currently disabled. Contact an administrator for an account.')
        ).toBeVisible();
        expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
        expect(screen.getByLabelText('Username')).toBeDisabled();
    });
});
