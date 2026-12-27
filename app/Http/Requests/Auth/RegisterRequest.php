<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Pterodactyl\Actions\Users\CreateUser;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) config('pterodactyl.registration.enabled', true);
    }

    /**
     * Public registration has a deliberately small input allow-list. In particular,
     * it never accepts root_admin, external_id, preferences, or extension fields.
     *
     * @return ValidationRules
     */
    public function rules(): array
    {
        $rules = CreateUser::rules();

        return [
            'email' => $rules['email'],
            'username' => $rules['username'],
            'name_first' => $rules['name_first'],
            'name_last' => $rules['name_last'],
            'password' => ['required', 'confirmed', ...CreateUser::passwordRules()],
        ];
    }

    public function attributes(): array
    {
        return [
            'name_first' => 'First name',
            'name_last' => 'Last name',
        ];
    }
}
