<?php
declare(strict_types=1);

function create_user(PDO $pdo, array $input): void
{
    $name = field_text($input, 'name', 120);
    $email = strtolower(field_text($input, 'email', 190));
    $password = (string) ($input['password'] ?? '');
    $roleCode = (string) ($input['role'] ?? '');
    $serviceId = (int) ($input['serviceId'] ?? 0);

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new ApiError('Saisissez une adresse e-mail valide.');
    }
    if (strlen($password) < 12) {
        throw new ApiError('Le mot de passe doit contenir au moins 12 caractères.');
    }
    if (!in_array($roleCode, ['RESPONSABLE', 'UTILISATEUR'], true)) {
        throw new ApiError('Le profil sélectionné est invalide.');
    }
    if ($roleCode === 'UTILISATEUR' && $serviceId < 1) {
        throw new ApiError('Un service est obligatoire pour un utilisateur.');
    }
    if ($serviceId > 0 && !active_service_exists($pdo, $serviceId)) {
        throw new ApiError('Le service sélectionné n’est pas valide.');
    }

    $roleId = find_role_id($pdo, $roleCode);
    if (!$roleId) {
        throw new RuntimeException('Les rôles initiaux sont absents de la base de données.');
    }
    insert_user_account(
        $pdo,
        $roleId,
        $serviceId > 0 ? $serviceId : null,
        $name,
        $email,
        password_hash($password, PASSWORD_DEFAULT)
    );
}
