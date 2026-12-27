<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Api\Client\DeploymentControllerTest;

use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\EggVariable;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Tag;
use Pterodactyl\Models\User;
use Pterodactyl\Tests\Integration\Api\Client\ClientApiIntegrationTestCase;
use Pterodactyl\Tests\Support\Fakes\FakeDaemonServer;

uses(ClientApiIntegrationTestCase::class);

/**
 * Create one tagged egg with a public editable value and an administrator-only value.
 *
 * @return array{egg: Egg, node: Node, allocation: Allocation, user: User}
 */
function deploymentFixtures(): array
{
    $tag = Tag::factory()->create(['slug' => 'minecraft-deployment-test']);
    $egg = Egg::factory()->create(['name' => 'Minecraft']);
    $egg->tags()->attach($tag);
    EggVariable::factory()->for($egg)->viewable()->editable()->create([
        'name' => 'Server port',
        'env_variable' => 'SERVER_PORT',
        'default_value' => '25565',
        'rules' => 'required|integer',
    ]);
    EggVariable::factory()->for($egg)->create([
        'name' => 'Administrator value',
        'env_variable' => 'ADMIN_VALUE',
        'default_value' => 'admin-only',
        'rules' => 'required|string',
    ]);

    $node = Node::factory()->withLocation()->create(['memory' => 4096, 'disk' => 40960]);
    $node->eggTags()->attach($tag);
    $allocation = Allocation::factory()->for($node)->create();
    $user = User::factory()->create();

    config()->set('pterodactyl.client_features.servers', [
        'enabled' => true,
        'max_per_user' => 1,
        'egg_uuid' => $egg->uuid,
        'egg_tag' => 'minecraft-deployment-test',
        'memory' => 256,
        'disk' => 1024,
        'cpu' => 100,
    ]);

    return compact('egg', 'node', 'allocation', 'user');
}

test('deployment options expose only the configured egg and editable variables', function () {
    $fixtures = deploymentFixtures();

    $this->actingAs($fixtures['user'])->getJson('/api/client/server-deployments')
        ->assertOk()
        ->assertJsonPath('object', 'server_deployment')
        ->assertJsonPath('attributes.enabled', true)
        ->assertJsonPath('attributes.can_create', true)
        ->assertJsonPath('attributes.eggs.0.uuid', $fixtures['egg']->uuid)
        ->assertJsonPath('attributes.eggs.0.available', true)
        ->assertJsonPath('attributes.eggs.0.variables.0.env_variable', 'SERVER_PORT')
        ->assertJsonCount(1, 'attributes.eggs.0.variables');
});

test('a normal user can deploy an owned server without supplying hidden variables', function () {
    $fixtures = deploymentFixtures();
    $fake = new FakeDaemonServer;

    $this->actingAs($fixtures['user'])->postJson('/api/client/server-deployments', [
        'name' => 'My Minecraft server',
        'egg_uuid' => $fixtures['egg']->uuid,
        'environment' => ['SERVER_PORT' => '25566'],
    ])->assertCreated()->assertJsonPath('attributes.server_owner', true);

    $server = Server::query()->where('name', 'My Minecraft server')->firstOrFail();
    expect($server->owner_id)->toBe($fixtures['user']->id)
        ->and($server->memory)->toBe(256)
        ->and($server->disk)->toBe(1024)
        ->and($server->cpu)->toBe(100);

    $values = $server->serverVariables()->with('variable')->get()
        ->mapWithKeys(fn ($record): array => [$record->variable->env_variable => $record->variable_value])
        ->all();
    expect($values['SERVER_PORT'])->toBe('25566')
        ->and($values['ADMIN_VALUE'])->toBe('admin-only');
    $fake->assertCreated();
});

test('a client cannot override an administrator-only egg variable', function () {
    $fixtures = deploymentFixtures();
    $fake = new FakeDaemonServer;

    $this->actingAs($fixtures['user'])->postJson('/api/client/server-deployments', [
        'name' => 'Should not exist',
        'egg_uuid' => $fixtures['egg']->uuid,
        'environment' => ['SERVER_PORT' => '25566', 'ADMIN_VALUE' => 'changed-by-client'],
    ])->assertUnprocessable();

    $this->assertDatabaseMissing('servers', ['name' => 'Should not exist']);
    $fake->assertNothingHappened();
});

test('disabled client deployment returns no choices and rejects creation', function () {
    $fixtures = deploymentFixtures();
    config()->set('pterodactyl.client_features.servers.enabled', false);
    $fake = new FakeDaemonServer;

    $this->actingAs($fixtures['user'])->getJson('/api/client/server-deployments')
        ->assertOk()
        ->assertJsonPath('attributes.enabled', false)
        ->assertJsonPath('attributes.can_create', false)
        ->assertJsonCount(0, 'attributes.eggs');

    $this->actingAs($fixtures['user'])->postJson('/api/client/server-deployments', [
        'name' => 'Should not exist',
        'egg_uuid' => $fixtures['egg']->uuid,
        'environment' => [],
    ])->assertForbidden();

    $this->assertDatabaseMissing('servers', ['name' => 'Should not exist']);
    $fake->assertNothingHappened();
});
