<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Contracts\Servers\CreatesClientServers;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\StoreDeploymentRequest;
use Pterodactyl\Http\Resources\Api\Client\ServerResource;
use Pterodactyl\Models\User;

#[Group('Client API', 'Endpoints authenticated as a panel user using a client API token.')]
#[Subgroup('Server Deployment', 'Discover and create servers available to the authenticated user.')]
class DeploymentController extends ClientApiController
{
    #[Endpoint('List client deployment options', 'Returns the Minecraft eggs, editable variables, resource limits, and account capacity available to the current user.')]
    public function index(Request $request, CreatesClientServers $deployments): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'object' => 'server_deployment',
            'attributes' => $deployments->options($user),
        ]);
    }

    #[Endpoint('Create client server', 'Deploys a Minecraft server owned by the current user through Wings.')]
    public function store(StoreDeploymentRequest $request, CreatesClientServers $deployments): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $server = $deployments->create($user, $request->validated());

        Activity::event('client:server.create')
            ->subject($server)
            ->property('name', $server->name)
            ->log();

        return ServerResource::make($server)
            ->withMeta([
                'is_server_owner' => true,
                'user_permissions' => $user->permissionsOn($server),
            ])
            ->respond(Response::HTTP_CREATED);
    }
}
