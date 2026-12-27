import { useEffect, useId, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
    useCreateClientServer,
    useDeploymentOptions,
    type DeploymentEgg,
    type DeploymentOptions,
    type DeploymentVariable,
} from '@/api/client/deployments';
import { httpErrorToHuman } from '@/api/http';
import Button from '@/components/elements/Button';
import Card from '@/components/elements/Card';
import Label from '@/components/elements/Label';
import PageContentBlock from '@/components/elements/PageContentBlock';
import PageHeading from '@/components/elements/PageHeading';
import Spinner from '@/components/elements/Spinner';
import { ServerError } from '@/components/elements/ScreenBlock';
import { TextInput } from '@/components/form/controls';

function defaults(egg: DeploymentEgg): Record<string, string> {
    return Object.fromEntries(egg.variables.map((variable) => [variable.env_variable, variable.default_value]));
}

function VariableField({
    variable,
    value,
    disabled,
    onChange,
}: {
    variable: DeploymentVariable;
    value: string;
    disabled: boolean;
    onChange: (value: string) => void;
}) {
    const id = useId();
    const helpId = `${id}-help`;

    return (
        <div>
            <Label htmlFor={id}>
                {variable.name}
                {variable.required && variable.is_editable ? ' *' : ''}
            </Label>
            <TextInput
                id={id}
                name={variable.env_variable}
                value={value}
                onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value)}
                readOnly={!variable.is_editable}
                disabled={disabled}
                aria-describedby={variable.description ? helpId : undefined}
            />
            {variable.description && (
                <p id={helpId} className='input-help'>
                    {variable.description}
                </p>
            )}
            {!variable.is_editable && <p className='input-help'>Set by the egg administrator.</p>}
        </div>
    );
}

function Unavailable({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className='rounded-sm border border-border bg-card p-6'>
            <h2 className='text-lg font-medium text-foreground'>{title}</h2>
            <div className='mt-2 text-sm text-muted-foreground'>{children}</div>
            <Link to='/' className='mt-5 inline-block text-sm text-accent hover:underline'>
                Back to dashboard
            </Link>
        </div>
    );
}

function UnavailableMessage({ attributes, eggs }: { attributes: DeploymentOptions; eggs: DeploymentEgg[] }) {
    if (!attributes.enabled) {
        return <p>An administrator has disabled normal-user server creation.</p>;
    }

    if (attributes.owned_servers >= attributes.max_servers) {
        return (
            <p>
                Your account can own {attributes.max_servers} server(s), and you already own {attributes.owned_servers}.
            </p>
        );
    }

    if (eggs.length === 0) {
        return (
            <p>
                Import a Minecraft egg tagged <code>minecraft</code>, or configure its UUID in the panel environment. No
                server has been created.
            </p>
        );
    }

    return (
        <p>
            No compatible node currently has enough free memory, disk, and an unassigned port. An administrator must
            configure a reachable Wings node and allocations. No server has been created.
        </p>
    );
}

function unavailableTitle(attributes: DeploymentOptions, eggs: DeploymentEgg[]): string {
    if (!attributes.enabled) {
        return 'Client server creation is disabled';
    }

    if (attributes.owned_servers >= attributes.max_servers) {
        return 'Server limit reached';
    }

    if (eggs.length === 0) {
        return 'No Minecraft egg is available';
    }

    return 'No server capacity is available';
}

const emptyEggs: DeploymentEgg[] = [];

export default function CreateServerPage() {
    const options = useDeploymentOptions();
    const createServer = useCreateClientServer();
    const [name, setName] = useState('');
    const [selectedUuid, setSelectedUuid] = useState('');
    const [environment, setEnvironment] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState('');

    const attributes = options.data?.attributes;
    const eggs = attributes?.eggs ?? emptyEggs;
    const selectedEgg = eggs.find((egg) => egg.uuid === selectedUuid);

    useEffect(() => {
        if (eggs.length === 0 || (selectedUuid && eggs.some((egg) => egg.uuid === selectedUuid))) {
            return;
        }

        const next = eggs.find((egg) => egg.available) ?? eggs[0];

        setSelectedUuid(next.uuid);
        setEnvironment(defaults(next));
    }, [eggs, selectedUuid]);

    const selectEgg = (uuid: string) => {
        const egg = eggs.find((candidate) => candidate.uuid === uuid);

        if (!egg) {
            return;
        }

        setSelectedUuid(uuid);
        setEnvironment(defaults(egg));
        setFormError('');
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setFormError('');

        if (!selectedEgg || !attributes?.can_create) {
            return;
        }

        if (!name.trim()) {
            setFormError('Enter a name for the server.');

            return;
        }

        const missing = selectedEgg.variables.find(
            (variable) =>
                variable.is_editable && variable.required && !(environment[variable.env_variable] ?? '').trim()
        );

        if (missing) {
            setFormError(`${missing.name} is required.`);

            return;
        }

        const editableEnvironment = Object.fromEntries(
            selectedEgg.variables
                .filter((variable) => variable.is_editable)
                .map((variable) => [
                    variable.env_variable,
                    environment[variable.env_variable] ?? variable.default_value,
                ])
        );

        try {
            const server = await createServer.mutateAsync({
                name: name.trim(),
                egg_uuid: selectedEgg.uuid,
                environment: editableEnvironment,
            });

            window.location.assign(`/server/${server.attributes.identifier}`);
        } catch {
            // The mutation displays the Wings or validation error; no fake success redirect.
        }
    };

    if (options.isLoading) {
        return (
            <PageContentBlock title='Create Server'>
                <Spinner size='large' centered />
            </PageContentBlock>
        );
    }

    if (options.error || !attributes) {
        return (
            <PageContentBlock title='Create Server'>
                <ServerError message={httpErrorToHuman(options.error)} onRetry={() => options.refetch()} />
            </PageContentBlock>
        );
    }

    const hasCapacity = eggs.some((egg) => egg.available);
    const title = unavailableTitle(attributes, eggs);

    return (
        <PageContentBlock title='Create Server'>
            <Link to='/' className='mb-4 inline-block text-sm text-muted-foreground hover:text-foreground'>
                Back to dashboard
            </Link>
            <PageHeading
                title='Create a Minecraft server'
                description='Choose an egg and configure the variables that the egg allows you to edit.'
                className='mb-6'
            />
            {!attributes.can_create || eggs.length === 0 || !hasCapacity ? (
                <Unavailable title={title}>
                    <UnavailableMessage attributes={attributes} eggs={eggs} />
                </Unavailable>
            ) : (
                <Card title='Server details' bodyClassName='space-y-5'>
                    <div className='rounded-sm bg-muted p-3 text-sm text-muted-foreground'>
                        {attributes.resources.memory} MB memory · {attributes.resources.disk} MB disk ·{' '}
                        {attributes.resources.cpu}% CPU
                        <br />
                        {attributes.owned_servers} of {attributes.max_servers} account server slot(s) used.
                    </div>
                    <form onSubmit={submit} noValidate className='space-y-5'>
                        <div>
                            <Label htmlFor='client-server-name'>Server name</Label>
                            <TextInput
                                id='client-server-name'
                                name='name'
                                value={name}
                                onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.currentTarget.value)}
                                placeholder='My Minecraft server'
                                disabled={createServer.isPending}
                                required
                            />
                        </div>
                        <div>
                            <Label htmlFor='client-server-egg'>Minecraft egg</Label>
                            <select
                                id='client-server-egg'
                                name='egg_uuid'
                                value={selectedUuid}
                                onChange={(event) => selectEgg(event.currentTarget.value)}
                                disabled={createServer.isPending}
                                className='w-full rounded-sm border border-border bg-background px-3 py-2 text-foreground'
                            >
                                {eggs.map((egg) => (
                                    <option key={egg.uuid} value={egg.uuid} disabled={!egg.available}>
                                        {egg.name}
                                        {egg.available ? '' : ' (no capacity)'}
                                    </option>
                                ))}
                            </select>
                            {selectedEgg?.description && <p className='input-help'>{selectedEgg.description}</p>}
                        </div>
                        {selectedEgg && selectedEgg.variables.length > 0 && (
                            <div className='space-y-4 border-t border-border pt-5'>
                                <h3 className='font-medium text-foreground'>Egg variables</h3>
                                {selectedEgg.variables.map((variable) => (
                                    <VariableField
                                        key={variable.env_variable}
                                        variable={variable}
                                        value={environment[variable.env_variable] ?? variable.default_value}
                                        disabled={createServer.isPending}
                                        onChange={(value) =>
                                            setEnvironment((current) => ({
                                                ...current,
                                                [variable.env_variable]: value,
                                            }))
                                        }
                                    />
                                ))}
                            </div>
                        )}
                        {formError && (
                            <p role='alert' className='text-sm text-destructive'>
                                {formError}
                            </p>
                        )}
                        <div className='flex justify-end'>
                            <Button type='submit' isLoading={createServer.isPending} disabled={!selectedEgg}>
                                Create server
                            </Button>
                        </div>
                    </form>
                </Card>
            )}
        </PageContentBlock>
    );
}
