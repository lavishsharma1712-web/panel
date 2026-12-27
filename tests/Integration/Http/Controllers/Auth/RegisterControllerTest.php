<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Http\Controllers\Auth\RegisterControllerTest;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Pterodactyl\Models\User;
use Pterodactyl\Tests\Integration\Http\HttpTestCase;

uses(HttpTestCase::class);

beforeEach(function () {
    Notification::fake();
});

test('the registration page is available only while public registration is enabled', function () {
    $this->get('/auth/register')->assertOk()->assertViewIs('templates.auth.core');

    config()->set('pterodactyl.registration.enabled', false);

    $this->get('/auth/register')->assertNotFound();
});

test('a public registration creates a regular user and starts a session', function () {
    $response = $this->postJson(route('auth.register.store'), [
        'email' => 'player@example.test',
        'username' => 'player',
        'name_first' => 'Alex',
        'name_last' => 'Player',
        'password' => 'correct-horse',
        'password_confirmation' => 'correct-horse',
        // This field is deliberately not accepted from the public request.
        'root_admin' => true,
    ]);

    $response->assertOk()
        ->assertJsonPath('data.complete', true)
        ->assertJsonPath('data.intended', '/')
        ->assertJsonPath('data.user.root_admin', false);

    $user = User::query()->where('email', 'player@example.test')->firstOrFail();
    expect($user->root_admin)->toBeFalse()
        ->and(Hash::check('correct-horse', $user->password))->toBeTrue();
    $this->assertAuthenticatedAs($user);
});

test('registration validation does not create an account', function () {
    $this->postJson(route('auth.register.store'), [
        'email' => 'not-an-email',
        'username' => 'player',
        'name_first' => 'Alex',
        'name_last' => 'Player',
        'password' => 'correct-horse',
        'password_confirmation' => 'different-password',
    ])->assertUnprocessable();

    $this->assertDatabaseMissing('users', ['username' => 'player']);
    $this->assertGuest();
});

test('disabled public registration rejects account creation', function () {
    config()->set('pterodactyl.registration.enabled', false);

    $this->postJson(route('auth.register.store'), [
        'email' => 'player@example.test',
        'username' => 'player',
        'name_first' => 'Alex',
        'name_last' => 'Player',
        'password' => 'correct-horse',
        'password_confirmation' => 'correct-horse',
    ])->assertForbidden();

    $this->assertDatabaseMissing('users', ['username' => 'player']);
    $this->assertGuest();
});
