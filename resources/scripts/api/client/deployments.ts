import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import type { ClientServerResource } from '@/api/generated';
import { notifyHttpError } from '@/plugins/notifications';

export interface DeploymentVariable {
    name: string;
    description: string | null;
    env_variable: string;
    default_value: string;
    is_editable: boolean;
    required: boolean;
    rules: string | null;
}

export interface DeploymentEgg {
    uuid: string;
    name: string;
    description: string | null;
    available: boolean;
    variables: DeploymentVariable[];
}

export interface DeploymentOptions {
    enabled: boolean;
    max_servers: number;
    owned_servers: number;
    can_create: boolean;
    resources: {
        memory: number;
        disk: number;
        cpu: number;
    };
    eggs: DeploymentEgg[];
}

export interface DeploymentResponse {
    object: 'server_deployment';
    attributes: DeploymentOptions;
}

export interface CreateDeploymentInput {
    name: string;
    egg_uuid: string;
    environment: Record<string, string>;
}

// These session endpoints are not yet in the Scribe OpenAPI document.
// Keep their transport here until `npm run api:refresh` can generate them.
export const deploymentOptionsQueryKey = ['client', 'server-deployments'] as const;

export const deploymentOptionsQueryOptions = () =>
    queryOptions({
        queryKey: deploymentOptionsQueryKey,
        queryFn: async ({ signal }): Promise<DeploymentResponse> => {
            const response = await http.get<DeploymentResponse>('/api/client/server-deployments', { signal });

            return response.data;
        },
    });

export const useDeploymentOptions = () => useQuery(deploymentOptionsQueryOptions());

export const useCreateClientServer = () =>
    useMutation({
        mutationFn: async (input: CreateDeploymentInput): Promise<ClientServerResource> => {
            const response = await http.post<ClientServerResource>('/api/client/server-deployments', input);

            return response.data;
        },
        onSuccess: (server) => {
            toast.success('Server installation started', { description: server.attributes.name });
        },
        onError: (error) => notifyHttpError(error, 'Unable to create server'),
    });
