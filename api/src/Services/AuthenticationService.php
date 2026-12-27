<?php
declare(strict_types=1);

function authenticate_user(PDO $pdo, array $input): void
{
    $email = strtolower(field_text($input, 'email', 190));
    $password = (string) ($input['password'] ?? '');
    $user = find_active_credentials($pdo, $email);
    if (!$user || !password_verify($password, $user['mot_de_passe_hash'])) {
        throw new ApiError('Adresse e-mail ou mot de passe incorrect.', 401);
    }
    establish_user_session((int) $user['id_utilisateur']);
    send_bootstrap($pdo);
}

function create_initial_manager(PDO $pdo, array $input): void
{
    $name = field_text($input, 'name', 120);
    $email = strtolower(field_text($input, 'email', 190));
    $password = (string) ($input['password'] ?? '');
    validate_account_credentials($email, $password);

    $pdo->beginTransaction();
    try {
        $roleId = lock_manager_role_id($pdo);
        if ($roleId === null) {
            throw new RuntimeException('Le rôle RESPONSABLE manque ; importez le schéma SQL.');
        }
        if (has_manager_account($pdo)) {
            throw new ApiError('Le responsable initial a déjà été créé.', 409);
        }
        $userId = insert_user_account(
            $pdo,
            $roleId,
            null,
            $name,
            $email,
            password_hash($password, PASSWORD_DEFAULT)
        );
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    establish_user_session($userId);
    send_bootstrap($pdo);
}

function register_user(PDO $pdo, array $input): void
{
    $name = field_text($input, 'name', 120);
    $email = strtolower(field_text($input, 'email', 190));
    $password = (string) ($input['password'] ?? '');
    $confirmPassword = (string) ($input['confirmPassword'] ?? '');
    $serviceId = (int) ($input['serviceId'] ?? 0);

    validate_account_credentials($email, $password);
    if ($password !== $confirmPassword) {
        throw new ApiError('Les mots de passe ne correspondent pas.');
    }
    if ($serviceId < 1 || !active_service_exists($pdo, $serviceId)) {
        throw new ApiError('Sélectionnez un service valide.');
    }
    if (email_account_exists($pdo, $email)) {
        throw new ApiError('Cette adresse e-mail est déjà utilisée.', 409);
    }

    $roleId = find_role_id($pdo, 'UTILISATEUR');
    if (!$roleId) {
        throw new RuntimeException('Le rôle utilisateur est absent de la base de données.');
    }

    insert_user_account(
        $pdo,
        $roleId,
        $serviceId,
        $name,
        $email,
        password_hash($password, PASSWORD_DEFAULT)
    );
    respond(['ok' => true]);
}

function close_user_session(PDO $pdo): void
{
    require_user($pdo);
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    respond(['ok' => true]);
}

function validate_account_credentials(string $email, string $password): void
{
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new ApiError('Saisissez une adresse e-mail valide.');
    }
    if (strlen($password) < 12) {
        throw new ApiError('Le mot de passe doit contenir au moins 12 caractères.');
    }
}

function establish_user_session(int $userId): void
{
    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}
