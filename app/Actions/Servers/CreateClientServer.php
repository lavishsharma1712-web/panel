<?php

declare(strict_types=1);

namespace Pterodactyl\Actions\Servers;

use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Contracts\Servers\CreatesClientServers;
use Pterodactyl\Contracts\Servers\CreatesServers;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Exceptions\Http\HttpForbiddenException;
use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\EggVariable;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Objects\DeploymentObject;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Servers\VariableValidatorService;

final readonly class CreateClientServer implements CreatesClientServers
{
    public function __construct(
        private CreatesServers $servers,
        private VariableValidatorService $validatorService,
    ) {}

    /**
     * Validate the small public payload before passing it to the administrative
     * provisioning action. Environment values are checked against the egg below.
     *
     * @return NormalizedValidationRules
     */
    public static function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'egg_uuid' => ['required', 'string', 'uuid'],
            'environment' => ['sometimes', 'array'],
        ];
    }

    /**
     * Describe only the choices a client may use. In particular, this does not
     * expose node hostnames, daemon tokens, or hidden egg variables.
     *
     * @return array{enabled: bool, max_servers: int, owned_servers: int, can_create: bool, resources: array{memory: int, disk: int, cpu: int}, eggs: list<array{uuid: string, name: string, description: string|null, available: bool, variables: list<array{name: string, description: string, env_variable: string, default_value: string, is_editable: bool, required: bool, rules: string|null}>}>}
     */
    public function options(User $user): array
    {
        $enabled = $this->enabled();
        $maximum = $this->maximumServers();
        $owned = $user->servers()->count();
        $eggs = $enabled ? $this->eggs() : [];
        $resources = $this->resources();

        return [
            'enabled' => $enabled,
            'max_servers' => $maximum,
            'owned_servers' => $owned,
            'can_create' => $enabled && $owned < $maximum && $eggs !== [],
            'resources' => $resources,
            'eggs' => array_map(fn (Egg $egg): array => [
                'uuid' => $egg->uuid,
                'name' => $egg->name,
                'description' => $egg->description,
                'available' => $this->hasCapacity($egg, $resources),
                'variables' => array_values($egg->variables
                    ->where('user_viewable', true)
                    ->sortBy('sort_order')
                    ->map(fn (EggVariable $variable): array => [
                        'name' => $variable->name,
                        'description' => $variable->description,
                        'env_variable' => $variable->env_variable,
                        'default_value' => (string) $variable->default_value,
                        'is_editable' => (bool) $variable->user_editable,
                        'required' => $variable->required,
                        'rules' => $variable->rules,
                    ])
                    ->all()),
            ], $eggs),
        ];
    }

    /**
     * Create a server as the current user, never as an administrator on their
     * behalf. Automatic deployment selects a compatible node and free allocation;
     * the underlying action still contacts Wings before reporting success.
     */
    public function create(User $user, array $input): Server
    {
        $this->ensureEnabled();
        $this->ensureWithinLimit($user);

        $validated = Validator::make($input, self::rules())->safe();
        $egg = $this->findEgg($validated->string('egg_uuid')->toString());
        $environment = $this->environment($egg, $validated->array('environment'));

        // Validate only variables a normal user may view and edit. Hidden values
        // are filled from the egg defaults and are never taken from the request.
        $this->validatorService->validate($egg, $environment, User::USER_LEVEL_USER);

        /** @var mixed $image */
        $image = Arr::first($egg->docker_images);
        /** @var mixed $startup */
        $startup = $egg->startup;
        throw_if(! is_string($image) || $image === '', DisplayException::class, 'The selected egg does not have a Docker image configured.');
        throw_if(! is_string($startup) || $startup === '', DisplayException::class, 'The selected egg does not have a startup command configured.');

        $resources = $this->resources();

        return $this->servers->create([
            'name' => $validated->string('name')->toString(),
            'owner_id' => $user->id,
            'egg_id' => $egg->id,
            'image' => $image,
            'startup' => $startup,
            'environment' => $environment,
            'memory' => $resources['memory'],
            'swap' => 0,
            'disk' => $resources['disk'],
            'io' => 500,
            'threads' => null,
            'cpu' => $resources['cpu'],
            'database_limit' => 0,
            'allocation_limit' => 0,
            'backup_limit' => 0,
            'start_on_completion' => false,
        ], new DeploymentObject);
    }

    private function enabled(): bool
    {
        return (bool) config('pterodactyl.client_features.servers.enabled', true);
    }

    private function ensureEnabled(): void
    {
        throw_if(! $this->enabled(), HttpForbiddenException::class, 'Client server creation is disabled.');
    }

    private function maximumServers(): int
    {
        return max(1, (int) config('pterodactyl.client_features.servers.max_per_user', 1));
    }

    private function ensureWithinLimit(User $user): void
    {
        $maximum = $this->maximumServers();
        $owned = $user->servers()->count();

        throw_if($owned >= $maximum, DisplayException::class, sprintf(
            'You have reached the limit of %d server(s) for your account.',
            $maximum,
        ));
    }

    /** @return array{memory: int, disk: int, cpu: int} */
    private function resources(): array
    {
        return [
            'memory' => max(128, (int) config('pterodactyl.client_features.servers.memory', 1024)),
            'disk' => max(1024, (int) config('pterodactyl.client_features.servers.disk', 2048)),
            'cpu' => max(0, (int) config('pterodactyl.client_features.servers.cpu', 100)),
        ];
    }

    /** @return list<Egg> */
    private function eggs(): array
    {
        $uuid = (string) config('pterodactyl.client_features.servers.egg_uuid', '');
        $tag = (string) config('pterodactyl.client_features.servers.egg_tag', 'minecraft');
        $query = Egg::query()->with(['tags', 'variables'])->orderBy('name');

        if ($uuid !== '') {
            $query->where('uuid', $uuid);
        } else {
            $query->whereHas('tags', fn ($query) => $query->where('slug', $tag));
        }

        return array_values($query->get()->all());
    }

    private function findEgg(string $uuid): Egg
    {
        foreach ($this->eggs() as $egg) {
            if ($egg->uuid === $uuid) {
                return $egg;
            }
        }

        throw ValidationException::withMessages([
            'egg_uuid' => 'Select an available Minecraft egg.',
        ]);
    }

    /**
     * Check configured capacity without contacting Wings. A successful creation
     * still depends on Wings accepting the deployment.
     *
     * @param  array{memory: int, disk: int, cpu: int}  $resources
     */
    private function hasCapacity(Egg $egg, array $resources): bool
    {
        $nodes = Node::query()
            ->viableFor($resources['memory'], $resources['disk'])
            ->forEggTags($egg->tagSlugs())
            ->forDeployTags([])
            ->where('nodes.maintenance_mode', false)
            ->get()
            ->map(fn (Node $node): int => $node->id)
            ->all();

        return $nodes !== [] && Allocation::query()->unassigned()->onNodes($nodes)->exists();
    }

    /**
     * Build the complete environment expected by the provisioning action. Only
     * editable, viewable variables can be overridden by the client.
     *
     * @param  array<array-key, mixed>  $submitted
     * @return array<string, bool|float|int|string|null>
     */
    private function environment(Egg $egg, array $submitted): array
    {
        $editable = $egg->variables
            ->where('user_viewable', true)
            ->where('user_editable', true)
            ->keyBy('env_variable');
        $values = [];

        foreach ($submitted as $key => $value) {
            if (! is_string($key) || ! $editable->has($key) || (! is_scalar($value) && $value !== null)) {
                throw ValidationException::withMessages([
                    'environment' => 'Only variables marked as editable by the egg may be changed.',
                ]);
            }

            $values[$key] = $value;
        }

        $environment = [];
        foreach ($egg->variables as $variable) {
            $key = $variable->env_variable;
            $environment[$key] = $editable->has($key) && array_key_exists($key, $values)
                ? $values[$key]
                : $variable->default_value;
        }

        return $environment;
    }
}
