<?php

declare(strict_types=1);

namespace Pterodactyl\Contracts\Servers;

use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

interface CreatesClientServers
{
    /**
     * Return the deployment choices visible to a normal panel user. Node addresses,
     * allocation details, and hidden egg variables are deliberately not included.
     *
     * @return array<string, mixed>
     */
    public function options(User $user): array;

    /**
     * Deploy a server owned by the authenticated user through Wings. The input is
     * validated again here so direct callers cannot bypass the client limits.
     *
     * @param  array<string, mixed>  $input  name, egg_uuid, and optionally environment
     *
     * @throws Throwable
     */
    public function create(User $user, array $input): Server;
}
