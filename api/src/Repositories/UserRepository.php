<?php
declare(strict_types=1);

function logged_in_user(PDO $pdo): ?array
{
    $id = (int) ($_SESSION['user_id'] ?? 0);
    if ($id < 1) {
        return null;
    }
    $query = $pdo->prepare(
        'SELECT u.id_utilisateur, u.id_role, u.id_service, u.nom, u.email, r.code AS role_code,
                s.nom AS service_nom
         FROM utilisateurs u
         INNER JOIN roles r ON r.id_role = u.id_role
         LEFT JOIN services s ON s.id_service = u.id_service
         WHERE u.id_utilisateur = :id AND u.actif = 1'
    );
    $query->execute(['id' => $id]);
    $user = $query->fetch();
    if (!$user) {
        unset($_SESSION['user_id']);
        return null;
    }
    return $user;
}

function find_active_credentials(PDO $pdo, string $email): ?array
{
    $query = $pdo->prepare(
        'SELECT id_utilisateur, mot_de_passe_hash
         FROM utilisateurs WHERE email = :email AND actif = 1'
    );
    $query->execute(['email' => $email]);
    $user = $query->fetch();
    return $user ?: null;
}

function email_account_exists(PDO $pdo, string $email): bool
{
    $query = $pdo->prepare('SELECT 1 FROM utilisateurs WHERE email = :email LIMIT 1');
    $query->execute(['email' => $email]);
    return $query->fetchColumn() !== false;
}

function find_role_id(PDO $pdo, string $roleCode): ?int
{
    $query = $pdo->prepare('SELECT id_role FROM roles WHERE code = :code');
    $query->execute(['code' => $roleCode]);
    $roleId = $query->fetchColumn();
    return $roleId === false ? null : (int) $roleId;
}

function lock_manager_role_id(PDO $pdo): ?int
{
    $roleId = $pdo->query("SELECT id_role FROM roles WHERE code = 'RESPONSABLE' FOR UPDATE")->fetchColumn();
    return $roleId === false ? null : (int) $roleId;
}

function has_manager_account(PDO $pdo): bool
{
    $count = $pdo->query(
        "SELECT COUNT(*) FROM utilisateurs u
         INNER JOIN roles r ON r.id_role = u.id_role
         WHERE r.code = 'RESPONSABLE'"
    )->fetchColumn();
    return (int) $count > 0;
}

function insert_user_account(
    PDO $pdo,
    int $roleId,
    ?int $serviceId,
    string $name,
    string $email,
    string $passwordHash
): int {
    $query = $pdo->prepare(
        'INSERT INTO utilisateurs (id_role, id_service, nom, email, mot_de_passe_hash, actif)
         VALUES (:role, :service, :name, :email, :password, 1)'
    );
    $query->execute([
        'role' => $roleId,
        'service' => $serviceId,
        'name' => $name,
        'email' => $email,
        'password' => $passwordHash,
    ]);
    return (int) $pdo->lastInsertId();
}

function active_service_exists(PDO $pdo, int $serviceId): bool
{
    $query = $pdo->prepare('SELECT id_service FROM services WHERE id_service = :id AND actif = 1');
    $query->execute(['id' => $serviceId]);
    return $query->fetchColumn() !== false;
}
