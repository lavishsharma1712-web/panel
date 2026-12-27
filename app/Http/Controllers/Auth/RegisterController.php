<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Auth;

use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Unauthenticated;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Contracts\Users\CreatesUsers;
use Pterodactyl\Http\Requests\Auth\RegisterRequest;

#[Group('Authentication', 'Browser session authentication endpoints used by the panel frontend.', authenticated: false)]
class RegisterController extends AbstractLoginController
{
    /**
     * Render the same React authentication shell as the other auth pages.
     */
    public function index(): View
    {
        abort_unless((bool) config('pterodactyl.registration.enabled', true), 404);

        return view('templates/auth.core');
    }

    /**
     * Create a non-administrator account and establish its browser session.
     */
    #[Unauthenticated]
    #[Endpoint('Register', 'Creates a regular panel account and starts a browser session when public registration is enabled.')]
    #[BodyParam('email', 'string', 'The account email address.', required: true, example: 'player@example.com')]
    #[BodyParam('username', 'string', 'The unique account username.', required: true, example: 'player')]
    #[BodyParam('name_first', 'string', 'The account first name.', required: true, example: 'Alex')]
    #[BodyParam('name_last', 'string', 'The account last name.', required: true, example: 'Player')]
    #[BodyParam('password', 'string', 'The account password.', required: true, example: 'correct-horse-battery-staple')]
    #[BodyParam('password_confirmation', 'string', 'Confirmation matching the password.', required: true, example: 'correct-horse-battery-staple')]
    public function store(RegisterRequest $request, CreatesUsers $users, CompletesLogins $logins): JsonResponse
    {
        $user = $users->create([
            'email' => $request->string('email')->toString(),
            'username' => $request->string('username')->toString(),
            'name_first' => $request->string('name_first')->toString(),
            'name_last' => $request->string('name_last')->toString(),
            'password' => $request->string('password')->toString(),
            // This value is server-controlled; it is never read from the request.
            'root_admin' => false,
        ]);

        return $this->sendLoginResponse($logins->complete($user), $request);
    }
}
