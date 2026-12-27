import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
    authCompleteLoginCheckpointMutation,
    authLoginMutation,
    authLogoutMutation,
    authRequestPasswordResetEmailMutation,
    authResetPasswordMutation,
} from '@/api/generated/@tanstack/react-query.gen';
import { authGetCsrfCookie } from '@/api/generated/sdk.gen';
import http from '@/api/http';
import { notifyHttpError } from '@/plugins/notifications';

export interface RegisterInput {
    body: {
        email: string;
        username: string;
        name_first: string;
        name_last: string;
        password: string;
        password_confirmation: string;
        'g-recaptcha-response': string;
    };
}

export interface RegisterResponse {
    data: {
        complete: boolean;
        intended?: string;
        confirmation_token?: string | null;
    };
}

export const useLogin = () =>
    useMutation({
        ...authLoginMutation(),
        onMutate: async () => {
            await authGetCsrfCookie();
        },
        onError: (error) => notifyHttpError(error, 'Unable to log in'),
    });

// This browser-session endpoint is not yet in the Scribe OpenAPI document.
// Keep its transport here until `npm run api:refresh` can generate it.
export const useRegister = () =>
    useMutation({
        onMutate: async () => {
            await authGetCsrfCookie();
        },
        mutationFn: async ({ body }: RegisterInput): Promise<RegisterResponse> => {
            const response = await http.post<RegisterResponse>('/auth/register', body);

            return response.data;
        },
        onError: (error) => notifyHttpError(error, 'Unable to create account'),
    });

export const useLoginCheckpoint = () =>
    useMutation({
        ...authCompleteLoginCheckpointMutation(),
        onError: (error) => notifyHttpError(error, 'Unable to verify two-step code'),
    });

export const useRequestPasswordResetEmail = () =>
    useMutation({
        ...authRequestPasswordResetEmailMutation(),
        onSuccess: (response) => toast.success(response.status || 'Password reset email sent'),
        onError: (error) => notifyHttpError(error, 'Unable to request password reset'),
    });

export const usePerformPasswordReset = () =>
    useMutation({
        ...authResetPasswordMutation(),
        onError: (error) => notifyHttpError(error, 'Unable to reset password'),
    });

export const useLogout = () =>
    useMutation({
        ...authLogoutMutation(),
        onSettled: () => {
            window.location.assign('/');
        },
    });
