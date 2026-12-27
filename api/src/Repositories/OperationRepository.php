<?php
declare(strict_types=1);

function create_operation_number(): string
{
    return 'OP-' . gmdate('Ymd-His') . '-' . strtoupper(bin2hex(random_bytes(3)));
}

function insert_operation(PDO $pdo, array $actor, string $type, string $date, ?int $serviceId, ?string $reason): int
{
    $query = $pdo->prepare(
        'INSERT INTO operations
           (numero_operation, type_operation, date_heure_operation, id_auteur, id_service, motif)
         VALUES (:number, :type, :date, :author, :service, :reason)'
    );
    $query->execute([
        'number' => create_operation_number(),
        'type' => $type,
        'date' => $date,
        'author' => $actor['id_utilisateur'],
        'service' => $serviceId,
        'reason' => $reason,
    ]);
    return (int) $pdo->lastInsertId();
}

function find_operation_for_cancellation(PDO $pdo, string $number): ?array
{
    $query = $pdo->prepare(
        'SELECT id_operation, numero_operation, id_service, annulee_le, operation_annulation_id
         FROM operations WHERE numero_operation = :number FOR UPDATE'
    );
    $query->execute(['number' => $number]);
    $operation = $query->fetch();
    return $operation ?: null;
}

function operation_is_cancellation(PDO $pdo, int $operationId): bool
{
    $query = $pdo->prepare(
        'SELECT id_operation FROM operations WHERE operation_annulation_id = :operation LIMIT 1'
    );
    $query->execute(['operation' => $operationId]);
    return $query->fetchColumn() !== false;
}

function operation_lines_for_cancellation(PDO $pdo, int $operationId): array
{
    $query = $pdo->prepare(
        'SELECT id_produit, quantite_mouvement
         FROM lignes_operation WHERE id_operation = :operation ORDER BY numero_ligne'
    );
    $query->execute(['operation' => $operationId]);
    return $query->fetchAll();
}

function mark_operation_cancelled(
    PDO $pdo,
    int $operationId,
    int $managerId,
    string $cancelledAt,
    int $cancellationOperationId
): void {
    $query = $pdo->prepare(
        'UPDATE operations
         SET annulee_le = :cancelled_at,
             annulee_par = :manager,
             operation_annulation_id = :cancellation
         WHERE id_operation = :operation AND annulee_le IS NULL'
    );
    $query->execute([
        'cancelled_at' => $cancelledAt,
        'manager' => $managerId,
        'cancellation' => $cancellationOperationId,
        'operation' => $operationId,
    ]);
    if ($query->rowCount() !== 1) {
        throw new ApiError('Cette opération a déjà été annulée.', 409);
    }
}

function add_operation_line(
    PDO $pdo,
    int $operationId,
    int $lineNumber,
    int $productId,
    int $deltaMilli
): void {
    $productQuery = $pdo->prepare(
        'SELECT stock_actuel FROM produits WHERE id_produit = :id AND actif = 1 FOR UPDATE'
    );
    $productQuery->execute(['id' => $productId]);
    $row = $productQuery->fetch();
    if (!$row) {
        throw new ApiError('Un produit sélectionné n’est plus disponible.', 409);
    }

    $beforeMilli = milli_units($row['stock_actuel'], 'Stock actuel');
    $afterMilli = $beforeMilli + $deltaMilli;
    if ($afterMilli < 0) {
        throw new ApiError('Stock insuffisant pour l’un des produits sélectionnés.', 409);
    }

    $insert = $pdo->prepare(
        'INSERT INTO lignes_operation
           (id_operation, numero_ligne, id_produit, quantite_mouvement, stock_avant, stock_apres)
         VALUES (:operation, :line, :product, :quantity, :before, :after)'
    );
    $insert->execute([
        'operation' => $operationId,
        'line' => $lineNumber,
        'product' => $productId,
        'quantity' => ($deltaMilli < 0 ? '-' : '') . decimal_string(abs($deltaMilli)),
        'before' => decimal_string($beforeMilli),
        'after' => decimal_string($afterMilli),
    ]);
}

function stock_transaction(PDO $pdo, callable $work)
{
    $pdo->exec('SET @realstak_operation_tx = 1');
    try {
        $pdo->beginTransaction();
        $result = $work();
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    } finally {
        $pdo->exec('SET @realstak_operation_tx = 0');
    }
}
