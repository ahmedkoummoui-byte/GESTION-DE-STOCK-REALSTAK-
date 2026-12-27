<?php
declare(strict_types=1);

function create_service(PDO $pdo, array $input): void
{
    $name = field_text($input, 'name', 100);
    $existing = find_service_by_name($pdo, $name);
    if ($existing) {
        if (!(bool) $existing['actif']) {
            reactivate_service_record($pdo, (int) $existing['id_service']);
            return;
        }
        throw new ApiError('Un service portant ce nom existe déjà.', 409);
    }
    insert_service_record($pdo, $name);
}

function archive_service(PDO $pdo, array $input): void
{
    $serviceId = (int) ($input['serviceId'] ?? 0);
    if ($serviceId < 1) {
        throw new ApiError('Sélectionnez un service valide.');
    }
    if (service_has_active_users($pdo, $serviceId)) {
        throw new ApiError('Ce service est encore affecté à un compte actif. Réaffectez ce compte avant de le retirer.', 409);
    }
    archive_service_record($pdo, $serviceId);
}
