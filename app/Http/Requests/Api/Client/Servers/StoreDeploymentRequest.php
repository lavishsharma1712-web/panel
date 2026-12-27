<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers;

use Illuminate\Validation\Rule;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;

class StoreDeploymentRequest extends ClientApiRequest
{
    /**
     * Egg variables are validated against the selected egg in the creation action;
     * this request only establishes the shape of the public client payload.
     *
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'egg_uuid' => ['required', 'string', 'uuid', Rule::exists('eggs', 'uuid')],
            'environment' => ['sometimes', 'array'],
        ];
    }

    public function attributes(): array
    {
        return [
            'egg_uuid' => 'Minecraft egg',
            'environment' => 'Server variables',
        ];
    }
}
