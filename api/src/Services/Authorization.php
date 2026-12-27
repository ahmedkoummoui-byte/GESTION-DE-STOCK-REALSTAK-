<?php
declare(strict_types=1);

function require_user(PDO $pdo): array
{
    $user = logged_in_user($pdo);
    if (!$user) {
        throw new ApiError('Connectez-vous pour continuer.', 401);
    }
    return $user;
}

function require_manager(PDO $pdo): array
{
    $user = require_user($pdo);
    if ($user['role_code'] !== 'RESPONSABLE') {
        throw new ApiError('Cette action est réservée au responsable.', 403);
    }
    return $user;
}
