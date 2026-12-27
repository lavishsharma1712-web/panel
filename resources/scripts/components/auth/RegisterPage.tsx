import { useId, useState, type ChangeEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useRegister } from '@/api/auth/queries';
import { useSiteSettings } from '@/api/settings/queries';
import AuthCard, { authLinkClass } from '@/themes/classic/views/auth/AuthCard';
import Button from '@/components/elements/Button';
import Label from '@/components/elements/Label';
import { TextInput } from '@/components/form/controls';
import { useCaptcha } from '@/views/auth/captcha';
import { useOpenLoginCheckpoint } from '@/sdk/navigation';

interface Values {
    username: string;
    email: string;
    nameFirst: string;
    nameLast: string;
    password: string;
    passwordConfirmation: string;
}

type FieldName = keyof Values;
type Errors = Partial<Record<FieldName, string>>;

const initialValues: Values = {
    username: '',
    email: '',
    nameFirst: '',
    nameLast: '',
    password: '',
    passwordConfirmation: '',
};

function Field({
    label,
    name,
    value,
    error,
    type = 'text',
    autoComplete,
    disabled,
    onChange,
}: {
    label: string;
    name: FieldName;
    value: string;
    error?: string;
    type?: 'text' | 'email' | 'password';
    autoComplete?: string;
    disabled: boolean;
    onChange: (name: FieldName, value: string) => void;
}) {
    const id = useId();
    const helpId = `${id}-help`;

    const change = (event: ChangeEvent<HTMLInputElement>) => onChange(name, event.currentTarget.value);

    return (
        <div>
            <Label htmlFor={id} isLight>
                {label}
            </Label>
            <TextInput
                id={id}
                name={name}
                type={type}
                value={value}
                onChange={change}
                autoComplete={autoComplete}
                disabled={disabled}
                $isLight
                $hasError={!!error}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? helpId : undefined}
            />
            {error && (
                <p id={helpId} className='input-help error'>
                    {error}
                </p>
            )}
        </div>
    );
}

function validate(values: Values): Errors {
    const errors: Errors = {};

    if (!values.username.trim()) {
        errors.username = 'A username is required.';
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
        errors.email = 'Enter a valid email address.';
    }

    if (!values.nameFirst.trim()) {
        errors.nameFirst = 'First name is required.';
    }

    if (!values.nameLast.trim()) {
        errors.nameLast = 'Last name is required.';
    }

    if (values.password.length < 8) {
        errors.password = 'Password must be at least 8 characters.';
    }

    if (values.passwordConfirmation !== values.password) {
        errors.passwordConfirmation = 'Passwords do not match.';
    }

    return errors;
}

export default function RegisterPage() {
    const [values, setValues] = useState<Values>(initialValues);
    const [errors, setErrors] = useState<Errors>({});
    const register = useRegister();
    const { Captcha, token } = useCaptcha();
    const openCheckpoint = useOpenLoginCheckpoint();
    const { registrationEnabled = true } = useSiteSettings();
    const disabled = !registrationEnabled || register.isPending;

    const change = (name: FieldName, value: string) => {
        setValues((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: undefined }));
    };

    const submit = async () => {
        if (disabled) {
            return;
        }

        const nextErrors = validate(values);

        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            return;
        }

        const captcha = await token();

        if (captcha === null) {
            return;
        }

        try {
            const response = await register.mutateAsync({
                body: {
                    email: values.email.trim(),
                    username: values.username.trim(),
                    name_first: values.nameFirst.trim(),
                    name_last: values.nameLast.trim(),
                    password: values.password,
                    password_confirmation: values.passwordConfirmation,
                    'g-recaptcha-response': captcha,
                },
            });

            if (response.data.complete) {
                window.location.assign(response.data.intended || '/');

                return;
            }

            if (response.data.confirmation_token) {
                await openCheckpoint(response.data.confirmation_token);
            }
        } catch {
            // The mutation displays the API validation or authentication error.
        }
    };

    return (
        <AuthCard title='Create your account' submit={() => void submit()} className='py-8'>
            {!registrationEnabled && (
                <p className='mb-4 rounded-sm border border-border bg-muted p-3 text-sm text-muted-foreground'>
                    Public registration is currently disabled. Contact an administrator for an account.
                </p>
            )}
            <div className='space-y-4'>
                <Field
                    label='Username'
                    name='username'
                    value={values.username}
                    error={errors.username}
                    autoComplete='username'
                    disabled={disabled}
                    onChange={change}
                />
                <Field
                    label='Email address'
                    name='email'
                    type='email'
                    value={values.email}
                    error={errors.email}
                    autoComplete='email'
                    disabled={disabled}
                    onChange={change}
                />
                <div className='grid gap-4 sm:grid-cols-2'>
                    <Field
                        label='First name'
                        name='nameFirst'
                        value={values.nameFirst}
                        error={errors.nameFirst}
                        autoComplete='given-name'
                        disabled={disabled}
                        onChange={change}
                    />
                    <Field
                        label='Last name'
                        name='nameLast'
                        value={values.nameLast}
                        error={errors.nameLast}
                        autoComplete='family-name'
                        disabled={disabled}
                        onChange={change}
                    />
                </div>
                <Field
                    label='Password'
                    name='password'
                    type='password'
                    value={values.password}
                    error={errors.password}
                    autoComplete='new-password'
                    disabled={disabled}
                    onChange={change}
                />
                <Field
                    label='Confirm password'
                    name='passwordConfirmation'
                    type='password'
                    value={values.passwordConfirmation}
                    error={errors.passwordConfirmation}
                    autoComplete='new-password'
                    disabled={disabled}
                    onChange={change}
                />
            </div>
            <div className='mt-6'>
                <Button type='submit' size='xlarge' disabled={disabled} isLoading={register.isPending}>
                    Create account
                </Button>
            </div>
            {Captcha && <Captcha />}
            <div className='mt-6 text-center'>
                <Link to='/auth/login' className={authLinkClass}>
                    Already have an account? Login
                </Link>
            </div>
        </AuthCard>
    );
}
