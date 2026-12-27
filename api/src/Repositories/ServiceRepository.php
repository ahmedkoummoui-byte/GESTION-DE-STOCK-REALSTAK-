<?php
declare(strict_types=1);

function find_service_by_name(PDO $pdo, string $name): ?array
{
    $query = $pdo->prepare(
        'SELECT id_service, actif FROM services WHERE nom = :name'
    );
    $query->execute(['name' => $name]);
    $service = $query->fetch();
    return $service ?: null;
}

function insert_service_record(PDO $pdo, string $name): void
{
    $query = $pdo->prepare('INSERT INTO services (nom, actif) VALUES (:name, 1)');
    $query->execute(['name' => $name]);
}

function reactivate_service_record(PDO $pdo, int $serviceId): void
{
    $query = $pdo->prepare('UPDATE services SET actif = 1 WHERE id_service = :id');
    $query->execute(['id' => $serviceId]);
}

function archive_service_record(PDO $pdo, int $serviceId): void
{
    $query = $pdo->prepare(
        'UPDATE services SET actif = 0 WHERE id_service = :id AND actif = 1'
    );
    $query->execute(['id' => $serviceId]);
    if ($query->rowCount() !== 1) {
        throw new ApiError('Ce service est introuvable ou déjà retiré.', 404);
    }
}

function service_has_active_users(PDO $pdo, int $serviceId): bool
{
    $query = $pdo->prepare(
        'SELECT id_utilisateur FROM utilisateurs
         WHERE id_service = :service AND actif = 1 LIMIT 1'
    );
    $query->execute(['service' => $serviceId]);
    return $query->fetchColumn() !== false;
}
