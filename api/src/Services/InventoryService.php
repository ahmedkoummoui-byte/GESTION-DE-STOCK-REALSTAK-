<?php
declare(strict_types=1);

function create_product(PDO $pdo, array $actor, array $input): void
{
    $reference = strtoupper(field_text($input, 'code', 50));
    $name = field_text($input, 'name', 160);
    $category = field_text($input, 'category', 100);
    $location = field_text($input, 'location', 120, false);
    $unitId = (int) ($input['unitId'] ?? 0);
    if ($unitId < 1) {
        throw new ApiError('Sélectionnez une unité valide.');
    }

    $quantityMilli = milli_units($input['quantity'] ?? '0', 'Quantité initiale');
    $minimumMilli = milli_units($input['minimum'] ?? '0', 'Seuil minimum');
    $allowsDecimals = active_unit_allows_decimals($pdo, $unitId);
    if ($allowsDecimals === null) {
        throw new ApiError('L’unité choisie n’est plus disponible.');
    }
    if (!$allowsDecimals && ($quantityMilli % 1000 !== 0 || $minimumMilli % 1000 !== 0)) {
        throw new ApiError('Cette unité n’accepte que des quantités entières.');
    }

    stock_transaction($pdo, static function () use (
        $pdo,
        $actor,
        $reference,
        $name,
        $category,
        $location,
        $unitId,
        $quantityMilli,
        $minimumMilli
    ): void {
        $categoryId = create_or_find_category($pdo, $category);
        $productId = insert_product_record($pdo, [
            'reference' => $reference,
            'categoryId' => $categoryId,
            'unitId' => $unitId,
            'name' => $name,
            'minimum' => decimal_string($minimumMilli),
            'location' => $location !== '' ? $location : null,
        ]);

        if ($quantityMilli > 0) {
            $operationId = insert_operation(
                $pdo,
                $actor,
                'ENTREE',
                gmdate('Y-m-d H:i:s') . '.000',
                null,
                'Stock initial'
            );
            add_operation_line($pdo, $operationId, 1, $productId, $quantityMilli);
        }
    });
}

function create_unit(PDO $pdo, array $actor, array $input): void
{
    $name = field_text($input, 'name', 60);
    $allowsDecimals = filter_var($input['allowsDecimals'] ?? false, FILTER_VALIDATE_BOOLEAN);
    if (find_unit_by_name($pdo, $name)) {
        throw new ApiError('Une unité portant ce nom existe déjà.', 409);
    }
    insert_unit_record($pdo, $name, $allowsDecimals, (int) $actor['id_utilisateur']);
}

function archive_product(PDO $pdo, array $input): void
{
    $productId = trim((string) ($input['productId'] ?? ''));
    if (!preg_match('/^\d{1,20}$/', $productId) || (int) $productId < 1) {
        throw new ApiError('Sélectionnez un produit valide.');
    }
    archive_product_record($pdo, $productId);
}

function create_operation(PDO $pdo, array $actor, array $input): void
{
    $typeLabels = [
        'Entrée' => 'ENTREE',
        'Consommation' => 'CONSOMMATION',
        'Ajustement' => 'AJUSTEMENT',
    ];
    $type = $typeLabels[(string) ($input['type'] ?? '')] ?? '';
    if ($type === '') {
        throw new ApiError('Le type d’opération est invalide.');
    }
    if ($actor['role_code'] !== 'RESPONSABLE' && $type !== 'CONSOMMATION') {
        throw new ApiError('Votre profil ne permet pas ce type d’opération.', 403);
    }

    $lines = $input['lines'] ?? null;
    if (!is_array($lines) || count($lines) < 1 || count($lines) > 100) {
        throw new ApiError('Ajoutez entre 1 et 100 lignes de produits.');
    }
    $reason = field_text($input, 'reason', 1000, false);
    $serviceId = null;
    if ($actor['role_code'] === 'RESPONSABLE') {
        $requestedService = (int) ($input['serviceId'] ?? 0);
        if ($requestedService > 0) {
            if (!active_service_exists($pdo, $requestedService)) {
                throw new ApiError('Le service sélectionné n’est plus disponible.');
            }
            $serviceId = $requestedService;
        }
    } else {
        $serviceId = (int) $actor['id_service'];
        if ($serviceId < 1) {
            throw new ApiError('Votre compte doit être associé à un service.', 403);
        }
    }

    $normalizedLines = [];
    $seenProducts = [];
    foreach ($lines as $line) {
        if (!is_array($line)) {
            throw new ApiError('Une ligne de produit est invalide.');
        }
        $productId = (int) ($line['productId'] ?? 0);
        if ($productId < 1 || isset($seenProducts[$productId])) {
            throw new ApiError('Chaque produit doit apparaître une seule fois dans une opération.');
        }
        $seenProducts[$productId] = true;
        if ($type === 'AJUSTEMENT' && isset($line['signedQuantity'])) {
            $signed = trim((string) $line['signedQuantity']);
            if (!preg_match('/^-?\d{1,9}(?:\.\d{1,3})?$/', $signed)) {
                throw new ApiError('La quantité d’ajustement est invalide.');
            }
            $negative = str_starts_with($signed, '-');
            $delta = milli_units(ltrim($signed, '-'), 'Quantité d’ajustement');
            if ($negative) {
                $delta *= -1;
            }
            if ($delta === 0) {
                throw new ApiError('La quantité doit être différente de zéro.');
            }
        } else {
            $amount = milli_units($line['quantity'] ?? '', 'Quantité');
            if ($amount === 0) {
                throw new ApiError('La quantité doit être différente de zéro.');
            }
            $delta = $type === 'CONSOMMATION' ? -$amount : $amount;
        }
        $normalizedLines[] = ['productId' => $productId, 'delta' => $delta];
    }

    if ($type === 'AJUSTEMENT' && $reason === '') {
        foreach ($normalizedLines as $line) {
            if ($line['delta'] < 0) {
                throw new ApiError('Un motif est obligatoire pour un ajustement négatif.');
            }
        }
    }

    stock_transaction($pdo, static function () use (
        $pdo,
        $actor,
        $type,
        $serviceId,
        $reason,
        $normalizedLines
    ): void {
        $dateValue = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
        $operationId = insert_operation(
            $pdo,
            $actor,
            $type,
            $dateValue,
            $serviceId,
            $reason !== '' ? $reason : null
        );
        foreach ($normalizedLines as $index => $line) {
            add_operation_line($pdo, $operationId, $index + 1, $line['productId'], $line['delta']);
        }
    });
}

function cancel_operation(PDO $pdo, array $actor, array $input): void
{
    $operationNumber = field_text($input, 'operationId', 40);
    stock_transaction($pdo, static function () use ($pdo, $actor, $operationNumber): void {
        $operation = find_operation_for_cancellation($pdo, $operationNumber);
        if (!$operation) {
            throw new ApiError('Cette opération est introuvable.', 404);
        }
        if ($operation['annulee_le'] !== null) {
            throw new ApiError('Cette opération a déjà été annulée.', 409);
        }
        $operationId = (int) $operation['id_operation'];
        if (operation_is_cancellation($pdo, $operationId)) {
            throw new ApiError('Une opération d’annulation ne peut pas être annulée.', 409);
        }

        $dateValue = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
        $cancellationId = insert_operation(
            $pdo,
            $actor,
            'AJUSTEMENT',
            $dateValue,
            $operation['id_service'] !== null ? (int) $operation['id_service'] : null,
            'Annulation de ' . $operationNumber
        );
        $lines = operation_lines_for_cancellation($pdo, $operationId);
        if (!$lines) {
            throw new ApiError('Cette opération ne contient aucune ligne à annuler.', 409);
        }
        foreach ($lines as $index => $line) {
            $quantity = (string) $line['quantite_mouvement'];
            $isNegative = str_starts_with($quantity, '-');
            $amount = milli_units(ltrim($quantity, '-'), 'Quantité d’origine');
            $inverse = $isNegative ? $amount : -$amount;
            add_operation_line($pdo, $cancellationId, $index + 1, (int) $line['id_produit'], $inverse);
        }
        mark_operation_cancelled(
            $pdo,
            $operationId,
            (int) $actor['id_utilisateur'],
            $dateValue,
            $cancellationId
        );
    });
}
